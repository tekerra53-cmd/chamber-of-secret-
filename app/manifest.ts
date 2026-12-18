import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OmoPlay",
    short_name: "OmoPlay",
    description: "Play. Connect. Compete together.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#050505",
    theme_color: "#050505",
    icons: [
      {
        src: "/logo.png?v=4",
        sizes: "any",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png?v=4",
        sizes: "any",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png?v=4",
        sizes: "any",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
