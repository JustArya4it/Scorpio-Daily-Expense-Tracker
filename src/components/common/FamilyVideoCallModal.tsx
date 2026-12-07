import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Phone,
  SwitchCamera,
  FlipHorizontal2,
  RotateCw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppLock } from '../../context/AppLockContext';
import { useDatabase } from '../../context/DatabaseContext';
import { UserAvatar } from './UserAvatar';
import {
  RTC_CONFIG,
  createCallMediaStream,
  waitForIceGatheringComplete
} from '../../utils/webrtcCall';
import { normalizeEmail } from '../../utils/familyMessages';
import {
  playCallConnectedSound,
  playIncomingRingSound,
  playOutgoingRingSound
} from '../../utils/soundEffects';

const TRANSPARENT_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function formatCallDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FamilyVideoCallModal: React.FC = () => {
  const { user } = useAuth();
  const { isLocked } = useAppLock();
  const {
    activeVideoCall,
    setActiveVideoCall,
    incomingVideoCall,
    answerIncomingCall,
    declineIncomingCall,
    publishCallSignal,
    fetchPeerCallSignal,
    endActiveVideoCall,
    familyAvatars
  } = useDatabase();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrorSelf, setMirrorSelf] = useState<boolean>(() => {
    try {
      return localStorage.getItem('scorpio_video_mirror') === 'true';
    } catch {
      return false;
    }
  });
  const [videoRotation, setVideoRotation] = useState<number>(() => {
    try {
      const val = Number(localStorage.getItem('scorpio_video_rotate') || '0');
      return [0, 90, 180, 270].includes(val) ? val : 0;
    } catch {
      return 0;
    }
  });
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const toggleMirrorSelf = () => {
    setMirrorSelf((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('scorpio_video_mirror', String(next));
      } catch {}
      return next;
    });
  };

  const cycleVideoRotation = () => {
    setVideoRotation((prev) => {
      const next = (prev + 90) % 360;
      try {
        localStorage.setItem('scorpio_video_rotate', String(next));
      } catch {}
      return next;
    });
  };

  // Attach streams ONLY if the element does not already point to the same MediaStream
  useEffect(() => {
    const localEl = localVideoRef.current;
    if (localEl && localStreamRef.current && localEl.srcObject !== localStreamRef.current) {
      localEl.srcObject = localStreamRef.current;
      localEl.play().catch(() => {});
    }
    const remoteEl = remoteVideoRef.current;
    if (remoteEl && remoteStreamRef.current && remoteEl.srcObject !== remoteStreamRef.current) {
      remoteEl.srcObject = remoteStreamRef.current;
      remoteEl.play().catch(() => {});
    }
  }, [activeVideoCall?.callId, hasRemoteStream]);

  // Smooth gentle ringing & connection chimes during calls
  useEffect(() => {
    if (isLocked) return;

    if (!activeVideoCall && incomingVideoCall?.callId) {
      playIncomingRingSound();
      const timer = window.setInterval(() => {
        playIncomingRingSound();
      }, 2400);
      return () => window.clearInterval(timer);
    }

    if (activeVideoCall?.status === 'ringing' && activeVideoCall.role === 'caller') {
      const initial = window.setTimeout(() => playOutgoingRingSound(), 300);
      const timer = window.setInterval(() => {
        playOutgoingRingSound();
      }, 2600);
      return () => {
        window.clearTimeout(initial);
        window.clearInterval(timer);
      };
    }

    if (activeVideoCall?.status === 'connected') {
      playCallConnectedSound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(activeVideoCall), activeVideoCall?.status, activeVideoCall?.role, incomingVideoCall?.callId, isLocked]);

  // Live call duration timer while connected
  useEffect(() => {
    if (activeVideoCall?.status !== 'connected') {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeVideoCall?.status]);

  // Main WebRTC setup & Google Drive signalling loop for the active call
  useEffect(() => {
    if (!activeVideoCall || isLocked) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    const callId = activeVideoCall.callId;
    const peerEmail = normalizeEmail(activeVideoCall.peerEmail);
    const role = activeVideoCall.role;
    const initialOfferSdp = activeVideoCall.offerSdp;

    setIsMicMuted(false);
    setIsCameraOff(false);
    setHasRemoteStream(false);

    const cleanupMedia = () => {
      if (pollTimer) window.clearInterval(pollTimer);
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      try {
        pcRef.current?.close();
      } catch {}
      localStreamRef.current = null;
      remoteStreamRef.current = null;
      pcRef.current = null;
    };

    const runCall = async () => {
      try {
        const { stream, videoEnabled } = await createCallMediaStream('user');
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (!videoEnabled) setIsCameraOff(true);
        if (localVideoRef.current && localVideoRef.current.srcObject !== stream) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        pc.ontrack = (event) => {
          const remoteStream = event.streams[0] || new MediaStream([event.track]);
          remoteStreamRef.current = remoteStream;
          setHasRemoteStream(true);
          if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== remoteStream) {
            remoteVideoRef.current.srcObject = remoteStream;
            remoteVideoRef.current.play().catch(() => {});
          }
        };

        pc.onconnectionstatechange = () => {
          if (cancelled) return;
          if (pc.connectionState === 'connected') {
            setActiveVideoCall((prev) =>
              prev && prev.callId === callId ? { ...prev, status: 'connected', error: undefined } : prev
            );
          } else if (pc.connectionState === 'failed') {
            setActiveVideoCall((prev) =>
              prev && prev.callId === callId
                ? {
                    ...prev,
                    status: 'error',
                    error: 'Direct video connection could not establish. Check your network or Wi-Fi.'
                  }
                : prev
            );
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
            setActiveVideoCall((prev) =>
              prev && prev.callId === callId && prev.status === 'connected'
                ? { ...prev, status: 'ended' }
                : prev
            );
          }
        };

        if (role === 'caller') {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true
          });
          await pc.setLocalDescription(offer);
          await waitForIceGatheringComplete(pc, 2500);
          if (cancelled) return;

          const completeOfferSdp = pc.localDescription?.sdp || offer.sdp;
          setActiveVideoCall((prev) =>
            prev && prev.callId === callId ? { ...prev, status: 'ringing' } : prev
          );

          await publishCallSignal(
            {
              callId,
              callerEmail: normalizeEmail(user.email),
              callerName: user.name || user.email.split('@')[0],
              callerPicture: user.picture,
              calleeEmail: peerEmail,
              calleeName: activeVideoCall.peerName,
              status: 'ringing',
              offerSdp: completeOfferSdp,
              updatedAt: new Date().toISOString()
            },
            peerEmail
          );

          let answerApplied = false;
          pollTimer = window.setInterval(async () => {
            if (cancelled) return;
            try {
              const peerSig = await fetchPeerCallSignal(callId);
              if (!peerSig || cancelled) return;

              if (peerSig.status === 'declined') {
                setActiveVideoCall((prev) =>
                  prev && prev.callId === callId
                    ? { ...prev, status: 'declined', error: `${prev.peerName} declined the call.` }
                    : prev
                );
                if (pollTimer) window.clearInterval(pollTimer);
                return;
              }

              if (peerSig.status === 'ended') {
                setActiveVideoCall(null);
                return;
              }

              if (!answerApplied && peerSig.status === 'answered' && peerSig.answerSdp) {
                answerApplied = true;
                setActiveVideoCall((prev) =>
                  prev && prev.callId === callId ? { ...prev, status: 'connecting' } : prev
                );
                await pc.setRemoteDescription(
                  new RTCSessionDescription({ type: 'answer', sdp: peerSig.answerSdp })
                );
              }
            } catch {}
          }, 1500);
        } else {
          // Callee flow
          if (!initialOfferSdp) {
            throw new Error('Missing incoming video call offer.');
          }
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: 'offer', sdp: initialOfferSdp })
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await waitForIceGatheringComplete(pc, 2500);
          if (cancelled) return;

          const completeAnswerSdp = pc.localDescription?.sdp || answer.sdp;
          await publishCallSignal(
            {
              callId,
              callerEmail: peerEmail,
              callerName: activeVideoCall.peerName,
              calleeEmail: normalizeEmail(user.email),
              calleeName: user.name || user.email.split('@')[0],
              status: 'answered',
              answerSdp: completeAnswerSdp,
              updatedAt: new Date().toISOString()
            },
            peerEmail
          );

          pollTimer = window.setInterval(async () => {
            if (cancelled) return;
            try {
              const peerSig = await fetchPeerCallSignal(callId);
              if (peerSig?.status === 'ended') {
                setActiveVideoCall(null);
              }
            } catch {}
          }, 2500);
        }
      } catch (err: any) {
        if (cancelled) return;
        setActiveVideoCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                status: 'error',
                error: err?.message || 'Camera or microphone permission was denied.'
              }
            : prev
        );
      }
    };

    runCall();

    return () => {
      cancelled = true;
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoCall?.callId, activeVideoCall?.role, isLocked]);

  if (isLocked) return null;

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMicMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  const handleFlipCamera = async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || !pc) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    const oldTrack = stream.getVideoTracks()[0];
    try {
      // Stop existing video track first so Android WebView releases the camera hardware
      if (oldTrack) {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      }

      let nextStream: MediaStream;
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: nextFacing } },
          audio: false
        });
      } catch {
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: nextFacing } },
          audio: false
        });
      }

      const newVideoTrack = nextStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const sender = pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === null);
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }
      stream.addTrack(newVideoTrack);
      newVideoTrack.enabled = !isCameraOff;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => {});
      }
      setFacingMode(nextFacing);
    } catch (err) {
      console.warn('Switch camera failed:', err);
    }
  };

  // 1. Incoming Call Ring Overlay (inside the app itself)
  if (!activeVideoCall && incomingVideoCall) {
    const callerEmail = normalizeEmail(incomingVideoCall.callerEmail);
    const callerAvatar = incomingVideoCall.callerPicture || familyAvatars[callerEmail];
    const callerName = incomingVideoCall.callerName || callerEmail.split('@')[0];

    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-fadeIn">
        <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-6 text-center space-y-6 shadow-2xl">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold uppercase tracking-wider">
              <Video className="w-3.5 h-3.5 animate-pulse" />
              Incoming Video Call
            </span>
          </div>

          <div className="flex flex-col items-center space-y-3">
            <div className="p-1.5 rounded-full ring-4 ring-emerald-500/40 animate-pulse">
              <UserAvatar
                src={callerAvatar}
                name={callerName}
                sizeClass="w-24 h-24"
                textSizeClass="text-3xl"
              />
            </div>
            <div>
              <h3 className="text-xl font-black text-white">{callerName}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{callerEmail}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={declineIncomingCall}
              className="min-h-[52px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/25 transition"
            >
              <PhoneOff className="w-5 h-5" />
              Decline
            </button>
            <button
              type="button"
              onClick={answerIncomingCall}
              className="min-h-[52px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition"
            >
              <Phone className="w-5 h-5" />
              Answer
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeVideoCall) return null;

  const statusText =
    activeVideoCall.status === 'starting'
      ? 'Starting camera...'
      : activeVideoCall.status === 'ringing'
      ? 'Ringing...'
      : activeVideoCall.status === 'connecting'
      ? 'Connecting video...'
      : activeVideoCall.status === 'connected'
      ? formatCallDuration(callSeconds)
      : activeVideoCall.status === 'declined'
      ? 'Call Declined'
      : activeVideoCall.status === 'error'
      ? 'Call Issue'
      : 'Call Ended';

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 text-white flex flex-col overflow-hidden">
      {/* Remote Peer Full-Screen Video */}
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        controls={false}
        disablePictureInPicture
        poster={TRANSPARENT_POSTER}
        className={`video-call-surface absolute inset-0 w-full h-full object-cover ${
          hasRemoteStream ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Fallback Center Avatar while waiting for remote video stream */}
      {!hasRemoteStream && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-4 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900">
          <div className="p-1.5 rounded-full ring-4 ring-emerald-500/30">
            <UserAvatar
              src={activeVideoCall.peerPicture || familyAvatars[activeVideoCall.peerEmail]}
              name={activeVideoCall.peerName}
              sizeClass="w-24 h-24"
              textSizeClass="text-3xl"
            />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black">{activeVideoCall.peerName}</h2>
            <p className="text-xs text-slate-400">{activeVideoCall.peerEmail}</p>
            <p className="text-xs font-bold text-emerald-400 pt-1">{statusText}</p>
            {activeVideoCall.error && (
              <p className="text-xs text-rose-400 max-w-xs mx-auto pt-2">
                {activeVideoCall.error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-3 bg-gradient-to-b from-black/70 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar
            src={activeVideoCall.peerPicture || familyAvatars[activeVideoCall.peerEmail]}
            name={activeVideoCall.peerName}
            sizeClass="w-9 h-9"
            textSizeClass="text-xs"
            borderClass="border border-white/30"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">{activeVideoCall.peerName}</p>
            <p className="text-[11px] text-emerald-300 font-semibold tabular-nums">{statusText}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMirrorSelf}
            title={mirrorSelf ? 'Unmirror self camera' : 'Mirror self camera'}
            aria-label="Mirror video"
            className={`min-h-[38px] min-w-[38px] p-2 rounded-full backdrop-blur-md transition flex items-center justify-center ${
              mirrorSelf ? 'bg-emerald-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={cycleVideoRotation}
            title={`Rotate video (${videoRotation}°)`}
            aria-label="Rotate video"
            className={`min-h-[38px] min-w-[38px] p-2 rounded-full backdrop-blur-md transition flex items-center justify-center ${
              videoRotation !== 0 ? 'bg-emerald-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Picture-in-Picture Local Self Camera Preview */}
      <div className="relative flex-1 pointer-events-none">
        <div className="pointer-events-auto absolute bottom-4 right-4 w-28 h-40 sm:w-36 sm:h-48 rounded-2xl overflow-hidden bg-slate-900 border-2 border-white/25 shadow-2xl">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            controls={false}
            disablePictureInPicture
            poster={TRANSPARENT_POSTER}
            style={{
              transform: `${mirrorSelf ? 'scaleX(-1) ' : ''}rotate(${videoRotation}deg)`.trim() || 'none'
            }}
            className={`video-call-surface w-full h-full object-cover ${
              isCameraOff ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {isCameraOff && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-800 text-slate-400">
              <VideoOff className="w-6 h-6" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Controls */}
      <div className="relative z-10 px-6 pt-4 pb-8 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={toggleMic}
          title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
          aria-label={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
          className={`w-12 h-12 rounded-full transition flex items-center justify-center ${
            isMicMuted
              ? 'bg-rose-500 text-white'
              : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-md'
          }`}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
          aria-label={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
          className={`w-12 h-12 rounded-full transition flex items-center justify-center ${
            isCameraOff
              ? 'bg-rose-500 text-white'
              : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-md'
          }`}
        >
          {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleFlipCamera}
          title="Switch Camera"
          aria-label="Switch Camera"
          className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-md transition flex items-center justify-center"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => endActiveVideoCall()}
          title="End Video Call"
          aria-label="End Video Call"
          className="w-14 h-14 p-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-xl shadow-rose-600/35 transition flex items-center justify-center"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
