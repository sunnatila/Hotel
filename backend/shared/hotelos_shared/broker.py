"""RabbitMQ broker client built on aio-pika: topic-exchange publish / subscribe."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable

import aio_pika
from aio_pika.abc import (
    AbstractExchange,
    AbstractIncomingMessage,
    AbstractRobustChannel,
    AbstractRobustConnection,
)
from pydantic import BaseModel

from .config import settings
from .db import AsyncSessionLocal
from .events import EVENT_PAYLOADS, BaseEvent, EventName
from .logging import get_logger
from .models import AuditLog

logger = get_logger("broker")

EXCHANGE_NAME = "hotelos.events"

EventHandler = Callable[[BaseEvent], Awaitable[None]]


def _to_payload_dict(event_name: EventName, payload: BaseModel | dict) -> dict:
    """Normalize a payload to a JSON-safe dict, validating it when possible."""
    schema = EVENT_PAYLOADS.get(event_name)
    if isinstance(payload, BaseModel):
        return payload.model_dump(mode="json")
    if schema is not None:
        return schema.model_validate(payload).model_dump(mode="json")
    return json.loads(json.dumps(payload, default=str))


class BrokerClient:
    """Async client for publishing and subscribing to HotelOS domain events.

    A single client is scoped to one service (``service_name``); subscription
    queues are named ``{service_name}.{event_name}`` so each service gets its
    own durable queue per event.
    """

    def __init__(self, service_name: str, amqp_url: str | None = None) -> None:
        self.service_name = service_name
        self._amqp_url = amqp_url or settings.RABBITMQ_URL
        self._connection: AbstractRobustConnection | None = None
        self._channel: AbstractRobustChannel | None = None
        self._exchange: AbstractExchange | None = None

    async def connect(self, max_retries: int = 10, base_delay: float = 1.0) -> None:
        """Connect to RabbitMQ, retrying with exponential backoff.

        Uses a *robust* connection, so the link auto-recovers — and consumers
        re-subscribe — after a transient disconnect.
        """
        delay = base_delay
        for attempt in range(1, max_retries + 1):
            try:
                self._connection = await aio_pika.connect_robust(self._amqp_url)
                self._channel = await self._connection.channel()
                await self._channel.set_qos(prefetch_count=16)
                self._exchange = await self._channel.declare_exchange(
                    EXCHANGE_NAME, aio_pika.ExchangeType.TOPIC, durable=True
                )
                logger.info(
                    "broker_connected", service=self.service_name, attempt=attempt
                )
                return
            except Exception as exc:  # noqa: BLE001 - retry on any connection error
                if attempt >= max_retries:
                    logger.error(
                        "broker_connect_failed",
                        service=self.service_name,
                        attempts=attempt,
                        error=str(exc),
                    )
                    raise
                logger.warning(
                    "broker_connect_retry",
                    service=self.service_name,
                    attempt=attempt,
                    retry_in=delay,
                    error=str(exc),
                )
                await asyncio.sleep(delay)
                delay = min(delay * 2, 30.0)

    async def close(self) -> None:
        """Close the broker connection if it is open."""
        if self._connection is not None and not self._connection.is_closed:
            await self._connection.close()
            logger.info("broker_closed", service=self.service_name)
        self._connection = None
        self._channel = None
        self._exchange = None

    async def publish(
        self, event_name: EventName | str, payload: BaseModel | dict
    ) -> BaseEvent:
        """Publish an event to the topic exchange and persist it to ``audit_logs``."""
        if self._exchange is None:
            raise RuntimeError("Broker is not connected; call connect() first")

        event_name = EventName(event_name)
        event = BaseEvent(
            event_name=event_name,
            payload=_to_payload_dict(event_name, payload),
        )
        message = aio_pika.Message(
            body=event.model_dump_json().encode(),
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            message_id=str(event.event_id),
            timestamp=event.occurred_at,
        )
        await self._exchange.publish(message, routing_key=event_name.value)
        # Local import avoids a circular dependency at module load.
        from hotelos_shared.metrics import EVENTS_PUBLISHED

        EVENTS_PUBLISHED.labels(
            event_name=event_name.value, service=self.service_name
        ).inc()
        logger.info(
            "event_published",
            event_name=event_name.value,
            event_id=str(event.event_id),
            service=self.service_name,
        )
        await self._persist_audit(event)
        return event

    async def subscribe(
        self, event_name: EventName | str, handler: EventHandler
    ) -> AbstractIncomingMessage:
        """Subscribe ``handler`` to an event via a durable, exchange-bound queue."""
        if self._channel is None or self._exchange is None:
            raise RuntimeError("Broker is not connected; call connect() first")

        event_name = EventName(event_name)
        queue_name = f"{self.service_name}.{event_name.value}"
        queue = await self._channel.declare_queue(queue_name, durable=True)
        await queue.bind(self._exchange, routing_key=event_name.value)

        async def _on_message(message: AbstractIncomingMessage) -> None:
            async with message.process(requeue=True):
                event = BaseEvent.model_validate_json(message.body)
                from hotelos_shared.metrics import EVENTS_CONSUMED

                EVENTS_CONSUMED.labels(
                    event_name=event.event_name.value, service=self.service_name
                ).inc()
                logger.info(
                    "event_received",
                    event_name=event.event_name.value,
                    event_id=str(event.event_id),
                    queue=queue_name,
                )
                await handler(event)

        await queue.consume(_on_message)
        logger.info("broker_subscribed", queue=queue_name, event_name=event_name.value)
        return queue

    async def _persist_audit(self, event: BaseEvent) -> None:
        """Persist a published event to the ``audit_logs`` table (best-effort).

        Failures here are logged but never propagated — auditing must not break
        event publishing.
        """
        try:
            async with AsyncSessionLocal() as session:
                session.add(
                    AuditLog(
                        event_name=event.event_name.value,
                        actor=event.payload.get("actor"),
                        payload=event.payload,
                        occurred_at=event.occurred_at,
                    )
                )
                await session.commit()
        except Exception as exc:  # noqa: BLE001 - audit must never break publish
            logger.error(
                "audit_persist_failed",
                event_name=event.event_name.value,
                error=str(exc),
            )
