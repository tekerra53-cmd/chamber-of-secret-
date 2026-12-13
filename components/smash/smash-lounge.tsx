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
  endSmashLounge,
  moderateSmashLoungeParticipant,
  postSmashLoungeMessage,
  removeSmashLoungeMessage,
  removeSmashLoungeParticipant,
} from "@/app/games/smash-or-pass/lounge-actions";
import { createClient } from "@/lib/supabase/client";

type LoungeRoom = {
  id: string;
  name: string;
  host_id: string;
  hostName: string;
  created_at: string;
};

type LoungeMessage = {
  id: string;
  room_id: string;
  author_id: string;
  body: string;
  created_at: string;
  username: string;
  moderated: boolean;
};

type LoungeParticipant = {
  id: string;
  name: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function remoteParticipant(participant: Participant): LoungeParticipant {
  return {
    id: participant.identity,
    name: participant.name || "Chamber member",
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<LoungeMessage[]>([]);
  const [participants, setParticipants] = useState<LoungeParticipant[]>([]);
  const [audioTracks, setAudioTracks] = useState<Track[]>([]);
  const [mutedIds, setMutedIds] = useState(() => new Set(mutedUserIds));
  const [connected, setConnected] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [newRoomName, setNewRoomName] = useState("The Gist Room");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!room) return;
    const supabase = createClient();
    supabaseRef.current = supabase;
    let active = true;
    const channel = supabase
      .channel(`smash-lounge-messages-${room.id}`)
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
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        void supabase
          .from("smash_lounge_messages")
          .select("id,room_id,author_id,body,created_at,moderated_at,profiles:author_id(username)")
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
                username: profile?.username ?? "Chamber member",
                moderated: Boolean(row.moderated_at),
              };
            });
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
  }, [room]);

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
      await createSmashLoungeRoom(newRoomName);
      setNotice("The live lounge is open. Refresh the page to join it.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the lounge.");
    } finally {
      setBusy(false);
    }
  }

  async function joinVoice() {
    setBusy(true);
    setError("");
    setNotice("");
    const nextRoom = new Room({ adaptiveStream: true, dynacast: true });
    try {
      const response = await fetch("/api/smash-lounge/token", { method: "POST" });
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
      });
      await nextRoom.connect(result.url, result.token);
      roomRef.current = nextRoom;
      syncParticipants();
      setConnected(true);
      try {
        await nextRoom.localParticipant.setMicrophoneEnabled(true);
        setMicrophoneEnabled(true);
      } catch {
        setNotice("You joined the room, but your microphone is unavailable. Check your browser microphone permission.");
      }
    } catch (caught) {
      nextRoom.disconnect();
      setError(caught instanceof Error ? caught.message : "Could not connect to the voice room.");
    } finally {
      setBusy(false);
    }
  }

  async function leaveVoice() {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setConnected(false);
    setMicrophoneEnabled(false);
    setParticipants([]);
    setAudioTracks([]);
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
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change your microphone.");
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !messageText.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await postSmashLoungeMessage(room.id, messageText);
      setMessages((current) => current.some((message) => message.id === result.id)
        ? current
        : [...current, {
            ...result,
            username: result.username,
            moderated: false,
          }].slice(-100));
      setMessageText("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send your message.");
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

  if (!room) {
    return (
      <section className="panel smash-lounge-empty">
        <span className="eyebrow">No live room</span>
        <h2>Start a space for everyone to join</h2>
        <p className="muted">
          Create the live lounge, then members can join the voice room and chat in real time.
          The person who opens it becomes the host.
        </p>
        <form className="smash-lounge-start" onSubmit={(event) => void startRoom(event)}>
          <label>
            Lounge name
            <input
              maxLength={80}
              minLength={3}
              onChange={(event) => setNewRoomName(event.currentTarget.value)}
              required
              value={newRoomName}
            />
          </label>
          <button className="button" disabled={busy} type="submit">
            {busy ? "Starting…" : "Start live lounge"}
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
    <section className="smash-lounge">
      <header className="panel smash-lounge-header">
        <div>
          <span className="eyebrow"><i className="smash-lounge-live-dot" /> LIVE LOUNGE</span>
          <h2>{room.name}</h2>
          <p className="muted">Hosted by {room.hostName} · {participants.length + (connected ? 1 : 0)} in voice</p>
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
            <button className="button-secondary" disabled={busy} onClick={() => void endRoom()} type="button">
              End lounge
            </button>
          )}
        </div>
      </header>

      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <p className="smash-error" role="alert">{error}</p>}

      <div className="smash-lounge-layout">
        <section className="panel smash-lounge-people">
          <div className="admin-section-heading">
            <div><h2>In the room</h2><p className="muted">Keep your mic muted when you’re not talking.</p></div>
            <span className="admin-count">{participants.length + (connected ? 1 : 0)}</span>
          </div>
          <ul className="smash-lounge-participants">
            {connected && (
              <li>
                <span><i className="smash-lounge-avatar">{username.slice(0, 1).toUpperCase()}</i>{username} (you){isHost ? " · host" : ""}</span>
                <strong>{mutedIds.has(userId) ? "Muted by host" : microphoneEnabled ? "Mic on" : "Listening"}</strong>
              </li>
            )}
            {participants.map((participant) => (
              <li key={participant.id}>
                <span>
                  <i className="smash-lounge-avatar">{participant.name.slice(0, 1).toUpperCase()}</i>
                  {participant.name}{participant.id === room.host_id ? " · host" : ""}
                </span>
                <div className="smash-lounge-person-actions">
                  <strong>{mutedIds.has(participant.id) ? "Muted by host" : "Mic available"}</strong>
                  {isHost && participant.id !== room.host_id && (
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
            {!connected && !participants.length && (
              <li className="muted">Join the voice room to see who’s talking.</li>
            )}
          </ul>
          {isHost && <p className="smash-lounge-host-note">As host, you can mute speakers, remove participants, moderate chat, or end the room.</p>}
          {audioTracks.map((track) => <RemoteAudio key={track.sid} track={track} />)}
        </section>

        <section className="panel smash-lounge-chat">
          <div className="admin-section-heading">
            <div><h2>Live chat</h2><p className="muted">Share a thought while the conversation is going.</p></div>
            <span className="admin-count">{messages.length} messages</span>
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
                <p>{message.body}</p>
                {message.moderated && <small>Removed by host</small>}
                {isHost && !message.moderated && (
                  <button
                    className="text-button danger"
                    disabled={busy}
                    onClick={() => void removeMessage(message.id)}
                    type="button"
                  >
                    Remove message
                  </button>
                )}
              </article>
            )) : <p className="muted">No messages yet. Say hello and get the gist going.</p>}
            <div ref={messagesEndRef} />
          </div>
          <form className="smash-lounge-message-form" onSubmit={(event) => void sendMessage(event)}>
            <label className="sr-only" htmlFor="smash-lounge-message">Write a message</label>
            <input
              id="smash-lounge-message"
              maxLength={500}
              onChange={(event) => setMessageText(event.currentTarget.value)}
              placeholder="Type a message…"
              value={messageText}
            />
            <button className="button" disabled={busy || !messageText.trim()} type="submit">Send</button>
          </form>
        </section>
      </div>
    </section>
  );
}
