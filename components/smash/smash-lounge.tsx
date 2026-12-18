"use client";

import {
  Room,
  RoomEvent,
  Track,
  type Participant,
} from "livekit-client";
import { useEffect, useRef, useState } from "react";
import {
  createSmashLoungeRoom,
  extendSmashLoungeRoom,
  endSmashLounge,
  moderateSmashLoungeParticipant,
  postSmashLoungeMessage,
  removeSmashLoungeMessage,
  removeSmashLoungeParticipant,
  toggleSmashLoungeReaction,
} from "@/app/games/smash-or-pass/lounge-actions";
import { createClient } from "@/lib/supabase/client";

const reactionEmojis = ["❤️", "😂", "🔥", "👏", "😮", "🥰"] as const;
const composerEmojis = ["😀", "😂", "🥰", "🔥", "👏", "✨"] as const;

type LoungeRoom = {
  id: string;
  name: string;
  host_id: string;
  hostName: string;
  created_at: string;
  expires_at: string;
};

type LoungeMessage = {
  id: string;
  room_id: string;
  author_id: string;
  body: string;
  created_at: string;
  reply_to_message_id: string | null;
  username: string;
  moderated: boolean;
};

type LoungeReaction = {
  message_id: string;
  user_id: string;
  emoji: string;
};

type LoungeParticipant = {
  id: string;
  name: string;
};

type LoungePresence = {
  username: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getSavedMicrophoneState(key: string) {
  try {
    const savedState = window.sessionStorage.getItem(key);
    return savedState === "enabled" || savedState === "muted" ? savedState : null;
  } catch (storageError) {
    console.error("Could not restore the Smash lounge voice session", storageError);
    return null;
  }
}

function saveMicrophoneState(key: string, enabled: boolean) {
  try {
    window.sessionStorage.setItem(key, enabled ? "enabled" : "muted");
  } catch (storageError) {
    console.error("Could not save the Smash lounge voice session", storageError);
  }
}

function clearSavedMicrophoneState(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch (storageError) {
    console.error("Could not clear the Smash lounge voice session", storageError);
  }
}

function remoteParticipant(participant: Participant): LoungeParticipant {
  return {
    id: participant.identity,
    name: participant.name || "OmoPlay member",
  };
}

function RemoteAudio({ track }: { track: Track }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);

  return <audio autoPlay ref={audioRef} />;
}

export function SmashLounge({
  room,
  userId,
  username,
  isHost,
  isRemoved,
  mutedUserIds,
}: {
  room: LoungeRoom | null;
  userId: string;
  username: string;
  isHost: boolean;
  isRemoved: boolean;
  mutedUserIds: string[];
}) {
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const roomRef = useRef<Room | null>(null);
  const voiceRestoreAttemptedRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const voiceSessionKey = `smash-lounge-voice:${room?.id ?? "none"}:${userId}`;
  const joinVoiceRef = useRef<(enableMicrophone?: boolean) => Promise<void>>(async () => {});
  const [messages, setMessages] = useState<LoungeMessage[]>([]);
  const [reactions, setReactions] = useState<LoungeReaction[]>([]);
  const [participants, setParticipants] = useState<LoungeParticipant[]>([]);
  const [loungeVisitors, setLoungeVisitors] = useState<LoungeParticipant[]>([]);
  const [audioTracks, setAudioTracks] = useState<Track[]>([]);
  const [speakingIds, setSpeakingIds] = useState(() => new Set<string>());
  const [chatRealtimeStatus, setChatRealtimeStatus] = useState<
    "connecting" | "live" | "reconnecting" | "error"
  >("connecting");
  const [mutedIds, setMutedIds] = useState(() => new Set(mutedUserIds));
  const [connected, setConnected] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [replyingTo, setReplyingTo] = useState<LoungeMessage | null>(null);
  const [participantSearch, setParticipantSearch] = useState("");
  const [newRoomName, setNewRoomName] = useState("The Gist Room");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [remainingMs, setRemainingMs] = useState(() => room ? Math.max(0, new Date(room.expires_at).getTime() - Date.now()) : 0);
  const attendeesById = new Map<
    string,
    LoungeParticipant & { isSelf: boolean; isInVoice: boolean }
  >();
  for (const visitor of loungeVisitors) {
    attendeesById.set(visitor.id, {
      ...visitor,
      isSelf: visitor.id === userId,
      isInVoice: false,
    });
  }
  for (const participant of participants) {
    attendeesById.set(participant.id, {
      ...participant,
      isSelf: participant.id === userId,
      isInVoice: true,
    });
  }
  if (connected) {
    attendeesById.set(userId, { id: userId, name: username, isSelf: true, isInVoice: true });
  }
  const attendees = [...attendeesById.values()];
  const voiceAttendees = attendees.filter((participant) => participant.isInVoice);
  const activeSpeakers = voiceAttendees.filter((participant) => speakingIds.has(participant.id));
  const featuredSpeakers = (activeSpeakers.length ? activeSpeakers : voiceAttendees).slice(0, 3);
  const visibleAttendees = attendees.filter((participant) =>
    participant.name.toLowerCase().includes(participantSearch.trim().toLowerCase()),
  );
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const countdownLabel = `${String(Math.floor(remainingSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const timeProgress = Math.min(100, Math.max(0, (remainingMs / (2 * 60 * 60 * 1000)) * 100));

  useEffect(() => {
    if (!room) return;
    const update = () => setRemainingMs(Math.max(0, new Date(room.expires_at).getTime() - Date.now()));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [room]);

  useEffect(() => {
    if (!room || isRemoved) return;
    const supabase = createClient();
    supabaseRef.current = supabase;
    setChatRealtimeStatus("connecting");
    setLoungeVisitors([]);
    let active = true;
    const channel = supabase
      .channel(`smash-lounge-messages-${room.id}`, { config: { presence: { key: userId } } })
      .on("presence", { event: "sync" }, () => {
        const visitors = Object.entries(channel.presenceState<LoungePresence>()).flatMap(
          ([id, presences]) => {
            const username = presences.find((presence) => typeof presence.username === "string")
              ?.username;
            return username ? [{ id, name: username }] : [];
          },
        );
        setLoungeVisitors([...new Map(visitors.map((visitor) => [visitor.id, visitor])).values()]);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "smash_lounge_messages",
          filter: `room_id=eq.${room.id}`,
        },
        async (payload) => {
          if (payload.eventType === "DELETE" || !isRecord(payload.new)) return;
          const row = payload.new;
          if (
            typeof row.id !== "string" ||
            typeof row.author_id !== "string" ||
            typeof row.body !== "string" ||
            typeof row.created_at !== "string"
          ) {
            return;
          }
          const { data: author, error: authorError } = await supabase
            .from("profiles")
            .select("username")
            .eq("id", row.author_id)
            .maybeSingle();
          if (!active) return;
          if (authorError || !author) {
            setError("Could not identify the member who posted in chat.");
            return;
          }
          const nextMessage: LoungeMessage = {
            id: row.id,
            room_id: room.id,
            author_id: row.author_id,
            body: row.body,
            created_at: row.created_at,
            reply_to_message_id:
              typeof row.reply_to_message_id === "string" ? row.reply_to_message_id : null,
            username: author.username,
            moderated: Boolean(row.moderated_at),
          };
          setMessages((current) => {
            const existingIndex = current.findIndex((message) => message.id === nextMessage.id);
            if (existingIndex < 0) return [...current, nextMessage].slice(-100);
            return current.map((message) =>
              message.id === nextMessage.id ? nextMessage : message,
            );
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "smash_lounge_message_reactions",
        },
        (payload) => {
          const row = payload.eventType === "DELETE" ? payload.old : payload.new;
          if (
            !isRecord(row) ||
            typeof row.message_id !== "string" ||
            typeof row.user_id !== "string" ||
            typeof row.emoji !== "string"
          ) {
            return;
          }
          const reaction = {
            message_id: row.message_id,
            user_id: row.user_id,
            emoji: row.emoji,
          };
          setReactions((current) => {
            const matches = (item: LoungeReaction) =>
              item.message_id === reaction.message_id &&
              item.user_id === reaction.user_id &&
              item.emoji === reaction.emoji;
            if (payload.eventType === "DELETE") return current.filter((item) => !matches(item));
            return current.some(matches) ? current : [...current, reaction];
          });
        },
      )
      .subscribe((status, subscriptionError) => {
        if (!active) return;
        if (status === "CLOSED") {
          setChatRealtimeStatus("reconnecting");
          return;
        }
        if (status !== "SUBSCRIBED") {
          setChatRealtimeStatus(
            status === "CHANNEL_ERROR" || status === "TIMED_OUT" ? "error" : "connecting",
          );
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("Smash lounge Realtime subscription failed", subscriptionError);
            setError("Live chat updates could not connect. Refresh the page to retry.");
          }
          return;
        }
        setChatRealtimeStatus("live");
        void channel.track({ username }).then((presenceStatus) => {
          if (!active || presenceStatus === "ok") return;
          console.error("Could not register lounge presence", presenceStatus);
          setError("Room presence could not connect. Refresh the page to retry.");
        }).catch((presenceError: unknown) => {
          if (!active) return;
          console.error("Could not register lounge presence", presenceError);
          setError("Room presence could not connect. Refresh the page to retry.");
        });
        void supabase
          .from("smash_lounge_messages")
          .select("id,room_id,author_id,body,created_at,moderated_at,reply_to_message_id,profiles:author_id(username)")
          .eq("room_id", room.id)
          .order("created_at", { ascending: false })
          .limit(100)
          .then(({ data, error: loadError }) => {
            if (!active) return;
            if (loadError) {
              setError("Could not load the lounge chat.");
              return;
            }
            const loaded = (data ?? []).reverse().map((row) => {
              const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
              return {
                id: row.id,
                room_id: row.room_id,
                author_id: row.author_id,
                body: row.body,
                created_at: row.created_at,
                reply_to_message_id: row.reply_to_message_id,
                username: profile?.username ?? "OmoPlay member",
                moderated: Boolean(row.moderated_at),
              };
            });
            const messageIds = loaded.map((message) => message.id);
            if (messageIds.length) {
              void supabase
                .from("smash_lounge_message_reactions")
                .select("message_id,user_id,emoji")
                .in("message_id", messageIds)
                .then(({ data: loadedReactions, error: reactionError }) => {
                  if (!active) return;
                  if (reactionError) {
                    setError("Could not load lounge reactions.");
                    return;
                  }
                  setReactions(loadedReactions ?? []);
                });
            } else {
              setReactions([]);
            }
            setMessages((current) => {
              const byId = new Map(loaded.map((message) => [message.id, message]));
              for (const message of current) byId.set(message.id, message);
              return [...byId.values()].slice(-100);
            });
          });
      });

    return () => {
      active = false;
      supabaseRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [room, isRemoved, userId, username]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(
    () => () => {
      roomRef.current?.disconnect();
    },
    [],
  );

  async function startRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const roomId = await createSmashLoungeRoom(newRoomName);
      window.location.assign(`/lounge?space=${roomId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the lounge.");
    } finally {
      setBusy(false);
    }
  }

  async function joinVoice(enableMicrophone = true) {
    if (!room) return;
    setBusy(true);
    setError("");
    setNotice("");
    const nextRoom = new Room({ adaptiveStream: true, dynacast: true });
    try {
      const response = await fetch(`/api/smash-lounge/token?space=${room.id}`, { method: "POST" });
      const result: unknown = await response.json();
      if (!response.ok || !isRecord(result) || typeof result.url !== "string" || typeof result.token !== "string") {
        const detail = isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Could not join the voice room.";
        throw new Error(detail);
      }

      const syncParticipants = () => {
        setParticipants([...nextRoom.remoteParticipants.values()].map(remoteParticipant));
      };
      nextRoom.on(RoomEvent.ParticipantConnected, syncParticipants);
      nextRoom.on(RoomEvent.ParticipantDisconnected, syncParticipants);
      nextRoom.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setSpeakingIds(new Set(speakers.map((speaker) => speaker.identity)));
      });
      nextRoom.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          setAudioTracks((current) => current.includes(track) ? current : [...current, track]);
        }
        syncParticipants();
      });
      nextRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
        setAudioTracks((current) => current.filter((item) => item !== track));
        syncParticipants();
      });
      nextRoom.on(RoomEvent.ParticipantPermissionsChanged, (_previous, participant) => {
        if (participant?.identity !== userId) return;
        const hostMuted = participant.permissions?.canPublish === false;
        setMutedIds((current) => {
          const next = new Set(current);
          if (hostMuted) next.add(userId);
          else next.delete(userId);
          return next;
        });
        if (hostMuted) setMicrophoneEnabled(false);
      });
      nextRoom.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        setConnected(false);
        setMicrophoneEnabled(false);
        setParticipants([]);
        setAudioTracks([]);
        setSpeakingIds(new Set());
      });
      await nextRoom.connect(result.url, result.token);
      roomRef.current = nextRoom;
      syncParticipants();
      setConnected(true);
      saveMicrophoneState(voiceSessionKey, enableMicrophone);
      if (enableMicrophone) {
        try {
          await nextRoom.localParticipant.setMicrophoneEnabled(true);
          setMicrophoneEnabled(true);
        } catch {
          saveMicrophoneState(voiceSessionKey, false);
          setNotice("You joined the room, but your microphone is unavailable. Check your browser microphone permission.");
        }
      }
    } catch (caught) {
      nextRoom.disconnect();
      setError(caught instanceof Error ? caught.message : "Could not connect to the voice room.");
    } finally {
      setBusy(false);
    }
  }

  joinVoiceRef.current = joinVoice;

  useEffect(() => {
    if (!room || voiceRestoreAttemptedRef.current === voiceSessionKey) return;
    voiceRestoreAttemptedRef.current = voiceSessionKey;
    const savedMicrophoneState = getSavedMicrophoneState(voiceSessionKey);
    if (savedMicrophoneState) {
      void joinVoiceRef.current(savedMicrophoneState === "enabled");
    }
  }, [room, voiceSessionKey]);

  async function leaveVoice() {
    roomRef.current?.disconnect();
    roomRef.current = null;
    clearSavedMicrophoneState(voiceSessionKey);
    setConnected(false);
    setMicrophoneEnabled(false);
    setParticipants([]);
    setAudioTracks([]);
    setSpeakingIds(new Set());
  }

  async function toggleMicrophone() {
    const currentRoom = roomRef.current;
    if (!currentRoom) return;
    setBusy(true);
    setError("");
    try {
      const enabled = !microphoneEnabled;
      await currentRoom.localParticipant.setMicrophoneEnabled(enabled);
      setMicrophoneEnabled(enabled);
      saveMicrophoneState(voiceSessionKey, enabled);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change your microphone.");
    } finally {
      setBusy(false);
    }
  }

  function insertAtCursor(value: string) {
    const input = messageInputRef.current;
    const focusedInput = input && input === document.activeElement ? input : null;
    const start = focusedInput?.selectionStart ?? messageText.length;
    const end = focusedInput?.selectionEnd ?? messageText.length;
    const nextText = `${messageText.slice(0, start)}${value}${messageText.slice(end)}`;
    setMessageText(nextText);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + value.length, start + value.length);
    });
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !messageText.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await postSmashLoungeMessage(room.id, messageText, replyingTo?.id ?? null);
      setMessages((current) => current.some((message) => message.id === result.id)
        ? current
        : [...current, {
            ...result,
            username: result.username,
            moderated: false,
          }].slice(-100));
      setMessageText("");
      setReplyingTo(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send your message.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!room || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await toggleSmashLoungeReaction(room.id, messageId, emoji);
      setReactions((current) => {
        const matches = (reaction: LoungeReaction) =>
          reaction.message_id === result.messageId &&
          reaction.user_id === result.userId &&
          reaction.emoji === result.emoji;
        if (!result.active) return current.filter((reaction) => !matches(reaction));
        return current.some(matches)
          ? current
          : [...current, {
              message_id: result.messageId,
              user_id: result.userId,
              emoji: result.emoji,
            }];
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your reaction.");
    } finally {
      setBusy(false);
    }
  }

  async function moderateParticipant(participantId: string, mute: boolean) {
    if (!room) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await moderateSmashLoungeParticipant(room.id, participantId, mute);
      setMutedIds((current) => {
        const next = new Set(current);
        if (mute) next.add(participantId);
        else next.delete(participantId);
        return next;
      });
      setNotice(mute ? "Participant muted." : "Participant can speak again.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update participant permissions.");
    } finally {
      setBusy(false);
    }
  }

  async function removeParticipant(participantId: string) {
    if (!room) return;
    setBusy(true);
    setError("");
    try {
      await removeSmashLoungeParticipant(room.id, participantId);
      setNotice("Participant removed from the lounge.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the participant.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMessage(messageId: string) {
    if (!room) return;
    setBusy(true);
    setError("");
    try {
      await removeSmashLoungeMessage(room.id, messageId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the message.");
    } finally {
      setBusy(false);
    }
  }

  async function endRoom() {
    if (!room || !window.confirm("End the live lounge and disconnect everyone?")) return;
    setBusy(true);
    setError("");
    try {
      await endSmashLounge(room.id);
      setNotice("The lounge has ended. Refresh to start another.");
      await leaveVoice();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not end the lounge.");
    } finally {
      setBusy(false);
    }
  }

  async function continueRoom() {
    if (!room) return;
    setBusy(true); setError("");
    try {
      await extendSmashLoungeRoom(room.id);
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not continue this Space.");
    } finally { setBusy(false); }
  }

  if (!room) {
    return (
      <section className="panel smash-lounge-empty">
        <span className="eyebrow">No live room</span>
        <h2>Start a space for everyone to join</h2>
        <p className="muted">
          Create a Space, then members can join the voice room and chat in real time.
          The person who opens it becomes the host.
        </p>
        <form className="smash-lounge-start" onSubmit={(event) => void startRoom(event)}>
          <label>
            Space name
            <input
              maxLength={80}
              minLength={3}
              onChange={(event) => setNewRoomName(event.currentTarget.value)}
              required
              value={newRoomName}
            />
          </label>
          <button className="button" disabled={busy} type="submit">
            {busy ? "Starting…" : "Start Space"}
          </button>
        </form>
        {notice && <p className="form-success" role="status">{notice}</p>}
        {error && <p className="smash-error" role="alert">{error}</p>}
      </section>
    );
  }

  if (isRemoved) {
    return (
      <section className="panel centered">
        <h2>You were removed from this lounge</h2>
        <p className="muted">You cannot join this session again.</p>
      </section>
    );
  }

  return (
    <section className="smash-lounge smash-lounge-redesign">
      <header className="panel smash-lounge-header">
        <div>
          <span className="eyebrow"><i className="smash-lounge-live-dot" /> LIVE LOUNGE</span>
          <h2>{room.name}</h2>
          <p className="muted">Hosted by {room.hostName} · {participants.length + (connected ? 1 : 0)} in voice</p>
          <div className={`space-countdown${remainingMs <= 20_000 ? " is-ending" : ""}`} aria-label={`${countdownLabel} remaining in this Space`}>
            <span>TIME LEFT</span><strong>{countdownLabel}</strong>
            <div aria-hidden="true" className="space-countdown-track"><i style={{ width: `${timeProgress}%` }} /></div>
          </div>
        </div>
        <div className="smash-lounge-voice-controls">
          {connected ? (
            <>
              <button
                className="button-secondary"
                disabled={busy || mutedIds.has(userId)}
                onClick={() => void toggleMicrophone()}
                type="button"
              >
                {mutedIds.has(userId) ? "Muted by host" : microphoneEnabled ? "Mute my mic" : "Unmute my mic"}
              </button>
              <button className="button-secondary" disabled={busy} onClick={() => void leaveVoice()} type="button">
                Leave voice
              </button>
            </>
          ) : (
            <button className="button" disabled={busy} onClick={() => void joinVoice()} type="button">
              {busy ? "Connecting…" : "Join voice"}
            </button>
          )}
          {isHost && (
            <>
              {remainingMs > 0 && remainingMs <= 20_000 && <button className="button" disabled={busy} onClick={() => void continueRoom()} type="button">Continue 2 hours</button>}
              <button className="button-secondary" disabled={busy} onClick={() => void endRoom()} type="button">End Space</button>
            </>
          )}
          <button className="button-secondary" disabled={busy} onClick={() => setShowCreate((value) => !value)} type="button">New Space</button>
        </div>
      </header>

      {showCreate && <form className="smash-lounge-start" onSubmit={(event) => void startRoom(event)}><label>Space name<input maxLength={80} minLength={3} onChange={(event) => setNewRoomName(event.currentTarget.value)} required value={newRoomName} /></label><button className="button" disabled={busy} type="submit">Start Space</button></form>}

      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <p className="smash-error" role="alert">{error}</p>}

      <div className="smash-lounge-live-layout">
        <section className="panel smash-lounge-stage">
          <div className="smash-lounge-stage-heading">
            <span className="smash-lounge-viewer-count">
              <svg aria-hidden="true" viewBox="0 0 20 18">
                <path d="M7.2 8.3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.1-.1a2.6 2.6 0 1 0 0-5.2m-11 12.6v-1.6a4.9 4.9 0 0 1 9.8 0v1.6H2.3Zm11-.2h4.4v-1.1a4.1 4.1 0 0 0-3.8-4.1" />
              </svg>
              {participants.length + (connected ? 1 : 0)} in voice
            </span>
          </div>
          {featuredSpeakers.length > 0 ? (
            <div className="smash-lounge-featured-grid">
              {featuredSpeakers.map((participant) => (
                <article className="smash-lounge-featured-speaker" key={participant.id}>
                  <i
                    className={`smash-lounge-avatar smash-lounge-avatar-ring${speakingIds.has(participant.id) ? " is-speaking" : ""}`}
                  >
                    {participant.name.slice(0, 1).toUpperCase()}
                  </i>
                  <strong>
                    {participant.name}
                    {participant.isSelf && <span> · you</span>}
                    {participant.id === room.host_id && <span> · host</span>}
                  </strong>
                  <small>
                    {speakingIds.has(participant.id)
                      ? "Speaking now"
                      : participant.isSelf && mutedIds.has(userId)
                        ? "Muted by host"
                        : participant.isSelf && microphoneEnabled
                          ? "Mic on"
                          : "In the room"}
                  </small>
                </article>
              ))}
            </div>
          ) : (
            <div className="smash-lounge-stage-empty">
              <h3>Take the stage</h3>
              <p>Join voice to appear here, talk with the room, and light up your speaker ring.</p>
            </div>
          )}
          {activeSpeakers.length > featuredSpeakers.length && (
            <p className="smash-lounge-more-speaking">
              +{activeSpeakers.length - featuredSpeakers.length} more speaking
            </p>
          )}
          {audioTracks.map((track) => <RemoteAudio key={track.sid} track={track} />)}
        </section>

        <section className="smash-lounge-attendees">
          <div className="smash-lounge-attendee-heading">
            <div>
              <h3>In the room · {attendees.length} {attendees.length === 1 ? "person" : "people"}</h3>
            </div>
            <label>
              <span className="sr-only">Search attendees</span>
              <input
                onChange={(event) => setParticipantSearch(event.currentTarget.value)}
                placeholder="Find someone..."
                type="search"
                value={participantSearch}
              />
            </label>
          </div>
          {attendees.length === 0 && !participantSearch && (
            <div className="smash-lounge-attendees-empty-card">Join voice to see who's here.</div>
          )}
          <ul className="smash-lounge-attendee-list">
            {visibleAttendees.map((participant) => (
              <li
                className={speakingIds.has(participant.id) ? "is-speaking" : ""}
                key={participant.id}
              >
                <i className="smash-lounge-attendee-avatar">
                  {participant.name.slice(0, 1).toUpperCase()}
                </i>
                <span className="smash-lounge-attendee-name">
                  <strong>
                    {participant.name}
                    {participant.isSelf && " (you)"}
                    {participant.id === room.host_id && " · host"}
                  </strong>
                  <small>
                    {!participant.isInVoice
                      ? "In lounge"
                      : speakingIds.has(participant.id)
                      ? "Speaking"
                      : mutedIds.has(participant.id)
                        ? "Muted"
                        : participant.isSelf
                          ? microphoneEnabled ? "Mic on" : "Listening"
                          : "In voice"}
                  </small>
                </span>
                <div className="smash-lounge-attendee-actions">
                  {!participant.isSelf && (
                    <button
                      className="text-button"
                      onClick={() => insertAtCursor(`@${participant.name} `)}
                      type="button"
                    >
                      @ Tag
                    </button>
                  )}
                  {isHost && participant.isInVoice && !participant.isSelf && participant.id !== room.host_id && (
                    <>
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() => void moderateParticipant(participant.id, !mutedIds.has(participant.id))}
                        type="button"
                      >
                        {mutedIds.has(participant.id) ? "Allow mic" : "Mute"}
                      </button>
                      <button
                        className="text-button danger"
                        disabled={busy}
                        onClick={() => void removeParticipant(participant.id)}
                        type="button"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
            {attendees.length > 0 && !visibleAttendees.length && (
              <li className="smash-lounge-attendees-empty">No attendees match that search.</li>
            )}
          </ul>
          {isHost && (
            <p className="smash-lounge-host-note">
              As host, you can mute speakers, remove participants, moderate chat, or end the room.
            </p>
          )}
        </section>

        <section className="panel smash-lounge-chat" id="live-chat">
          <div className="admin-section-heading">
            <div><h2>Live chat</h2></div>
            <div className="smash-lounge-chat-status">
              <span className={`smash-lounge-realtime-status is-${chatRealtimeStatus}`}>
                <i aria-hidden="true" />
                {chatRealtimeStatus === "live"
                  ? "Live"
                  : chatRealtimeStatus === "error"
                    ? "Disconnected"
                    : chatRealtimeStatus === "reconnecting"
                      ? "Reconnecting"
                      : "Connecting"}
              </span>
              <span className="admin-count">{messages.length} messages</span>
            </div>
          </div>
          <div aria-live="polite" className="smash-lounge-messages" role="log">
            {messages.length ? messages.map((message) => (
              <article className="smash-lounge-message" key={message.id}>
                <div>
                  <strong>{message.username}</strong>
                  <time dateTime={message.created_at}>
                    {new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </time>
                </div>
                {message.reply_to_message_id && (
                  <button
                    className="smash-lounge-reply-context"
                    onClick={() => {
                      const parent = messages.find((candidate) => candidate.id === message.reply_to_message_id);
                      if (parent) setReplyingTo(parent);
                    }}
                    type="button"
                  >
                    ↳ Replying to {messages.find((candidate) => candidate.id === message.reply_to_message_id)?.username ?? "an earlier message"}
                  </button>
                )}
                <p>
                  {message.body.split(/(@[^\s]+)/g).map((part, index) =>
                    part.startsWith("@")
                      ? <span className="smash-lounge-mention" key={`${message.id}-mention-${index}`}>{part}</span>
                      : part,
                  )}
                </p>
                {message.moderated && <small>Removed by host</small>}
                {!message.moderated && (
                  <>
                    <div className="smash-lounge-reactions" aria-label="Message reactions">
                      {reactionEmojis.map((emoji) => {
                        const matching = reactions.filter(
                          (reaction) => reaction.message_id === message.id && reaction.emoji === emoji,
                        );
                        const active = matching.some((reaction) => reaction.user_id === userId);
                        return (
                          <button
                            aria-label={`${active ? "Remove" : "Add"} ${emoji} reaction${matching.length ? `, ${matching.length} reactions` : ""}`}
                            aria-pressed={active}
                            className={active ? "is-active" : ""}
                            disabled={busy}
                            key={emoji}
                            onClick={() => void toggleReaction(message.id, emoji)}
                            type="button"
                          >
                            {emoji}{matching.length > 0 && <span>{matching.length}</span>}
                          </button>
                        );
                      })}
                    </div>
                    <div className="smash-lounge-message-actions">
                      <button
                        className="text-button"
                        onClick={() => {
                          setReplyingTo(message);
                          requestAnimationFrame(() => messageInputRef.current?.focus());
                        }}
                        type="button"
                      >
                        Reply
                      </button>
                      {isHost && (
                        <button
                          className="text-button danger"
                          disabled={busy}
                          onClick={() => void removeMessage(message.id)}
                          type="button"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </>
                )}
              </article>
            )) : null}
            <div ref={messagesEndRef} />
          </div>
          {replyingTo && (
            <div className="smash-lounge-replying">
              <span>
                Replying to <strong>{replyingTo.username}</strong>
                <small>{replyingTo.body}</small>
              </span>
              <button
                aria-label="Cancel reply"
                onClick={() => setReplyingTo(null)}
                type="button"
              >
                ×
              </button>
            </div>
          )}
          <form className="smash-lounge-message-form" onSubmit={(event) => void sendMessage(event)}>
            <label className="sr-only" htmlFor="smash-lounge-message">Write a message</label>
            <textarea
              id="smash-lounge-message"
              ref={messageInputRef}
              maxLength={500}
              onChange={(event) => setMessageText(event.currentTarget.value)}
              placeholder="Tag someone in the room or reply to a message."
              rows={2}
              value={messageText}
            />
            <div className="smash-lounge-composer-tools">
              <div aria-label="Insert emoji" className="smash-lounge-emoji-picker">
                {composerEmojis.map((emoji) => (
                  <button
                    aria-label={`Insert ${emoji}`}
                    key={emoji}
                    onClick={() => insertAtCursor(`${emoji} `)}
                    type="button"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <button className="button" disabled={busy || !messageText.trim()} type="submit">
                {busy ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
