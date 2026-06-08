import { useCallback, useEffect, useRef, useState } from "react";

import { tabletWs, type WsCallMessage } from "@/lib/ws-client";
import { useSetupStore } from "@/stores/setup-store";

/** Free public STUN servers are enough for hotel LANs where the tablet
 *  and the receptionist's browser sit on the same network. If you put
 *  the receptionist on a public IP behind NAT, add a TURN server here. */
const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export type CallState =
  | "idle" // no call in progress
  | "ringing" // we sent ring, waiting for accept
  | "connecting" // accepted, exchanging offer/answer
  | "in_call" // media flowing both ways
  | "ended" // remote/local hung up
  | "error"; // connection or media error

interface UseCallReturn {
  state: CallState;
  start: (roomNumber: string | null) => Promise<void>;
  hangup: () => void;
  /** Seconds elapsed since the call connected; 0 while ringing/idle. */
  durationSec: number;
  /** Latest non-fatal error message (e.g. "no receptionist online"). */
  error: string | null;
  /** True once microphone permission is granted. */
  micGranted: boolean;
}

/** Outbound-call hook for the tablet. Owns one RTCPeerConnection at
 *  a time; ``hangup()`` always tears it down. */
export function useCall(): UseCallReturn {
  const bearerToken = useSetupStore((s) => s.bearerToken);
  const [state, setState] = useState<CallState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [micGranted, setMicGranted] = useState(false);

  // Refs hold the imperative pieces — they shouldn't trigger re-renders.
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callIdRef = useRef<string>("");
  const remoteUserIdRef = useRef<string>("");
  const startedAtRef = useRef<number>(0);
  const tickerRef = useRef<number | null>(null);

  // Lazy <audio> element so the remote stream has a sink the moment we
  // get a track. We create it once and reuse — the OS auto-plays it.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const el = document.createElement("audio");
    el.autoplay = true;
    // Keep it mounted but invisible.
    el.style.display = "none";
    document.body.appendChild(el);
    remoteAudioRef.current = el;
    return () => {
      el.remove();
      remoteAudioRef.current = null;
    };
  }, []);

  // Open the WS once we have a bearer token.
  useEffect(() => {
    if (bearerToken) tabletWs.connect(bearerToken);
  }, [bearerToken]);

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
    setDurationSec(0);
  }, []);

  const hangup = useCallback(() => {
    // Even during ringing (no remote peer yet), tell the gateway so it
    // can dismiss every receptionist's incoming-call popover. When the
    // ``target_user_id`` is empty the backend treats call.end as a
    // role-wide broadcast.
    if (callIdRef.current) {
      tabletWs.send({
        action: "call.end",
        target_user_id: remoteUserIdRef.current || undefined,
        call_id: callIdRef.current,
      });
    }
    teardown();
    setState("ended");
  }, [teardown]);

  const buildPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.ontrack = (e) => {
      if (remoteAudioRef.current && e.streams[0]) {
        remoteAudioRef.current.srcObject = e.streams[0];
      }
    };
    pc.onicecandidate = (e) => {
      if (!e.candidate || !remoteUserIdRef.current) return;
      tabletWs.send({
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
        // Don't move to "ended" if we already manually hung up.
        setState((prev) =>
          prev === "in_call" || prev === "connecting" ? "ended" : prev,
        );
      }
    };

    return pc;
  }, []);

  // Subscribe to signaling messages from the gateway.
  useEffect(() => {
    return tabletWs.onMessage(async (msg: WsCallMessage) => {
      // Signaling fields live under ``payload`` (gateway nests them
      // there so the staff wsClient — which only forwards
      // {event,payload,at} — doesn't drop them).
      const p = (msg.payload ?? {}) as Record<string, unknown>;
      const callId = typeof p.call_id === "string" ? p.call_id : undefined;
      const fromUid = typeof p.from_user_id === "string" ? p.from_user_id : "";

      switch (msg.event) {
        case "call.accept": {
          // A receptionist picked up — generate and send the offer.
          if (callId !== callIdRef.current) return;
          remoteUserIdRef.current = fromUid;
          setState("connecting");
          const pc = pcRef.current;
          if (!pc) return;
          const offer = await pc.createOffer({ offerToReceiveAudio: true });
          await pc.setLocalDescription(offer);
          tabletWs.send({
            action: "call.offer",
            target_user_id: remoteUserIdRef.current,
            call_id: callIdRef.current,
            payload: pc.localDescription?.toJSON(),
          });
          break;
        }
        case "call.reject": {
          if (callId !== callIdRef.current) return;
          setError("Reception declined the call.");
          teardown();
          setState("ended");
          break;
        }
        case "call.answer": {
          const pc = pcRef.current;
          if (!pc || !p.sdp_or_ice) return;
          await pc.setRemoteDescription(
            p.sdp_or_ice as RTCSessionDescriptionInit,
          );
          break;
        }
        case "call.ice": {
          const pc = pcRef.current;
          if (!pc || !p.sdp_or_ice) return;
          try {
            await pc.addIceCandidate(p.sdp_or_ice as RTCIceCandidateInit);
          } catch {
            // Stale candidate after teardown — safe to ignore.
          }
          break;
        }
        case "call.end": {
          if (callId !== callIdRef.current) return;
          teardown();
          setState("ended");
          break;
        }
        case undefined: {
          // Server-side status pings stay on the top level
          // ({ type: "call.ringing", reached: N }).
          if (msg.type === "call.ringing" && (msg.reached ?? 0) === 0) {
            setError("No receptionist is online right now.");
            teardown();
            setState("error");
          }
          break;
        }
      }
    });
  }, [buildPeerConnection, teardown]);

  const start = useCallback(
    async (roomNumber: string | null) => {
      setError(null);
      setState("ringing");

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setMicGranted(true);
      } catch {
        setError("Microphone permission denied.");
        setState("error");
        return;
      }
      localStreamRef.current = stream;

      const pc = buildPeerConnection();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pcRef.current = pc;

      callIdRef.current = crypto.randomUUID();
      // Make sure the WS is open before ringing.
      if (!tabletWs.isOpen()) {
        // The connect() call upstream is async-handshakey; wait briefly.
        await new Promise((r) => setTimeout(r, 200));
      }
      tabletWs.send({
        action: "call.ring",
        call_id: callIdRef.current,
        room_number: roomNumber,
      });
    },
    [buildPeerConnection],
  );

  // Cleanup on unmount — guarantee the mic LED turns off when the user
  // closes the tab mid-call.
  useEffect(() => teardown, [teardown]);

  return { state, start, hangup, durationSec, error, micGranted };
}
