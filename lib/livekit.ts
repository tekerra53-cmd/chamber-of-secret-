import { RoomServiceClient } from "livekit-server-sdk";

export function getLiveKitConfig() {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!url || !apiKey || !apiSecret) {
    throw new Error("LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.");
  }

  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "wss:" && parsedUrl.protocol !== "ws:") {
    throw new Error("LIVEKIT_URL must use the ws:// or wss:// protocol.");
  }

  return { url, apiKey, apiSecret };
}

export function createLiveKitRoomService() {
  const { url, apiKey, apiSecret } = getLiveKitConfig();
  const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
}
