"""Integration test for the broker publish / subscribe roundtrip.

Requires a running RabbitMQ; the test is skipped automatically when the broker
cannot be reached.
"""

import asyncio
import uuid

import pytest

from hotelos_shared.broker import BrokerClient
from hotelos_shared.events import EventName


@pytest.mark.asyncio
async def test_publish_subscribe_roundtrip():
    publisher = BrokerClient("test-publisher")
    subscriber = BrokerClient("test-subscriber")

    try:
        await publisher.connect(max_retries=2, base_delay=0.5)
        await subscriber.connect(max_retries=2, base_delay=0.5)
    except Exception:
        pytest.skip("RabbitMQ is not available")

    received: dict = {}
    delivered = asyncio.Event()

    async def handler(event):
        received["event"] = event
        delivered.set()

    await subscriber.subscribe(EventName.ROOM_CLEANED, handler)

    room_id = uuid.uuid4()
    published = await publisher.publish(
        EventName.ROOM_CLEANED, {"room_id": str(room_id)}
    )

    try:
        await asyncio.wait_for(delivered.wait(), timeout=10)
    finally:
        await publisher.close()
        await subscriber.close()

    event = received["event"]
    assert event.event_name == EventName.ROOM_CLEANED
    assert event.event_id == published.event_id
    assert event.payload["room_id"] == str(room_id)
    assert event.version == 1
