import { useCallback, useEffect, useRef, useState } from "react";

import { wsClient, type WsMessage } from "@/lib/ws-client";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export type AnswerState =
  | "idle"
  | "ringing" // an incoming ring is showing, user hasn't decided
  | "connecting" // accepted, exchanging SDP / ICE
  | "in_call"
  | "ended"
  | "error";

export interface IncomingCall {
  call_id: string;
  from_user_id: string;
  room_number: number | string | null;
}

interface UseAnswerCallReturn {
  state: AnswerState;
  incoming: IncomingCall | null;
  /** Pick up the current incoming call. No-op if no ring is pending. */
  accept: () => Promise<void>;
  /** Decline the current incoming call. */
  reject: () => void;
  /** End an in-progress call. */
  hangup: () => void;
  durationSec: number;
  error: string | null;
}

/** Receptionist-side hook. Listens on the existing staff WebSocket for
 *  ``call.ring`` events and manages a single RTCPeerConnection through
 *  the accept → SDP → ICE → in_call → end lifecycle. Mount once in the
 *  shell so an incoming call is always heard. */
export function useAnswerCall(): UseAnswerCallReturn {
  const [state, setState] = useState<AnswerState>("idle");
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteUserIdRef = useRef<string>("");
  const callIdRef = useRef<string>("");
  const startedAtRef = useRef<number>(0);
  const tickerRef = useRef<number | null>(null);
  // Defer ICE candidates that arrive before our remote description is set.
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const el = document.createElement("audio");
    el.autoplay = true;
    el.style.display = "none";
    document.body.appendChild(el);
    remoteAudioRef.current = el;
    return () => {
      el.remove();
      remoteAudioRef.current = null;
    };
  }, []);

  const teardown = useCallback(() => {
    if (tickerRef.current !== null) {
      window.clearInterval(tickerRef.current);
      tickerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        /* ignore */
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    callIdRef.current = "";
    remoteUserIdRef.current = "";
    startedAtRef.current = 0;
    pendingIceRef.current = [];
    setDurationSec(0);
  }, []);

  const hangup = useCallback(() => {
    if (remoteUserIdRef.current && callIdRef.current) {
      wsClient.send({
        action: "call.end",
        target_user_id: remoteUserIdRef.current,
        call_id: callIdRef.current,
      });
    }
    teardown();
    setState("ended");
  }, [teardown]);

  const reject = useCallback(() => {
    if (incoming) {
      wsClient.send({
        action: "call.reject",
        target_user_id: incoming.from_user_id,
        call_id: incoming.call_id,
      });
    }
    setIncoming(null);
    setState("idle");
  }, [incoming]);

  const accept = useCallback(async () => {
    if (!incoming) return;
    setError(null);
    setState("connecting");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Microphone permission denied.");
      setState("error");
      setIncoming(null);
      return;
    }
    localStreamRef.current = stream;
    callIdRef.current = incoming.call_id;
    remoteUserIdRef.current = incoming.from_user_id;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.ontrack = (e) => {
      if (remoteAudioRef.current && e.streams[0]) {
        remoteAudioRef.current.srcObject = e.streams[0];
      }
    };
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      wsClient.send({
        action: "call.ice",
        target_user_id: remoteUserIdRef.current,
        call_id: callIdRef.current,
        payload: e.candidate.toJSON(),
      });
    };
    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      if (cs === "connected") {
        setState("in_call");
        if (startedAtRef.current === 0) {
          startedAtRef.current = Date.now();
          tickerRef.current = window.setInterval(() => {
            setDurationSec(
              Math.floor((Date.now() - startedAtRef.current) / 1000),
            );
          }, 1000);
        }
      } else if (cs === "failed" || cs === "closed" || cs === "disconnected") {
        setState((prev) =>
          prev === "in_call" || prev === "connecting" ? "ended" : prev,
        );
      }
    };
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pcRef.current = pc;

    // Tell the caller we picked up. They'll send the offer next.
    wsClient.send({
      action: "call.accept",
      target_user_id: incoming.from_user_id,
      call_id: incoming.call_id,
    });
    setIncoming(null);
  }, [incoming]);

  // Wire up signaling event handlers exactly once.
  useEffect(() => {
    const unsubRing = wsClient.subscribe("call.ring", (msg: WsMessage) => {
      // Don't show a new ring if we're already in a call.
      if (state !== "idle" && state !== "ended") return;
      const p = msg.payload as Record<string, unknown>;
      const callId = p.call_id;
      const fromUid = p.from_user_id;
      if (typeof callId !== "string" || typeof fromUid !== "string") return;
      setIncoming({
        call_id: callId,
        from_user_id: fromUid,
        room_number:
          typeof p.room_number === "string" || typeof p.room_number === "number"
            ? p.room_number
            : null,
      });
      setState("ringing");
    });

    const unsubOffer = wsClient.subscribe(
      "call.offer",
      async (msg: WsMessage) => {
        const pc = pcRef.current;
        const p = msg.payload as Record<string, unknown>;
        if (!pc || !p.sdp_or_ice) return;
        await pc.setRemoteDescription(
          p.sdp_or_ice as RTCSessionDescriptionInit,
        );
        // Flush any ICE candidates that arrived before the offer.
        for (const cand of pendingIceRef.current) {
          try {
            await pc.addIceCandidate(cand);
          } catch {
            /* ignore */
          }
        }
        pendingIceRef.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        wsClient.send({
          action: "call.answer",
          target_user_id: remoteUserIdRef.current,
          call_id: callIdRef.current,
          payload: pc.localDescription?.toJSON(),
        });
      },
    );

    const unsubIce = wsClient.subscribe("call.ice", async (msg: WsMessage) => {
      const pc = pcRef.current;
      const p = msg.payload as Record<string, unknown>;
      if (!pc || !p.sdp_or_ice) return;
      const cand = p.sdp_or_ice as RTCIceCandidateInit;
      if (pc.remoteDescription) {
        try {
          await pc.addIceCandidate(cand);
        } catch {
          /* ignore */
        }
      } else {
        pendingIceRef.current.push(cand);
      }
    });

    const unsubEnd = wsClient.subscribe("call.end", (msg: WsMessage) => {
      const p = msg.payload as Record<string, unknown>;
      // Three ways this fires:
      //   1. Ringing — caller cancelled before we picked up; dismiss the
      //      incoming-call popover for this call_id.
      //   2. In-call — remote side hung up; tear down our peer connection.
      //   3. A different call we're not part of; ignore.
      if (incoming && p.call_id === incoming.call_id) {
        setIncoming(null);
        setState("idle");
        return;
      }
      if (p.call_id !== callIdRef.current) return;
      teardown();
      setState("ended");
    });

    return () => {
      unsubRing();
      unsubOffer();
      unsubIce();
      unsubEnd();
    };
  }, [state, incoming, teardown]);

  useEffect(() => teardown, [teardown]);

  return { state, incoming, accept, reject, hangup, durationSec, error };
}
