"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { T } from "@/components/locale";
import { Button } from "@/components/ui";
import type { IScannerControls } from "@zxing/browser";

export function ProductCamera({ onCode }: { onCode: (code: string) => void }) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const deliver = useEffectEvent(onCode);

  useEffect(() => {
    const preview = video.current;
    if (!active || !preview) return;
    let stream: MediaStream | undefined;
    let controls: IScannerControls | undefined;
    let stopped = false;
    function stop() {
      stopped = true;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    }
    async function start() {
      try {
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (stopped) return stop();
        const reader = new BrowserMultiFormatOneDReader();
        controls = await reader.decodeFromStream(
          stream,
          preview!,
          (result, _, scanner) => {
            if (stopped || !result) return;
            controls = scanner;
            stop();
            setActive(false);
            deliver(result.getText().trim());
          },
        );
        if (stopped) controls.stop();
      } catch {
        if (stopped) return;
        stop();
        setActive(false);
        setError(
          "Camera unavailable. Allow camera access or enter the barcode or SKU.",
        );
      }
    }
    void start();
    return stop;
  }, [active]);

  return (
    <div className="product-camera">
      {active && (
        <div className="scanner-window">
          <video
            ref={video}
            aria-label="Product barcode camera"
            autoPlay
            muted
            playsInline
          />
        </div>
      )}
      <Button
        type="button"
        icon={Camera}
        variant="secondary"
        onClick={() => {
          setError("");
          setActive(!active);
        }}
      >
        <T>{active ? "Stop camera" : "Scan with camera"}</T>
      </Button>
      {error && (
        <p role="status">
          <T>{error}</T>
        </p>
      )}
    </div>
  );
}
