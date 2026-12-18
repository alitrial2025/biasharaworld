"use client";

import { useState, useSyncExternalStore } from "react";
import { Heart, Share2 } from "lucide-react";
import { T } from "./locale";
import { storefrontUsername } from "@/lib/storefront";

const key = "biashara-saved-shops";
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(key, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(key, update);
  };
}
function read() {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

export function useSavedShops() {
  const value = useSyncExternalStore(subscribe, read, () => "");
  return value
    .split(",")
    .filter((name) => storefrontUsername.safeParse(name).success)
    .slice(0, 50);
}

export function SaveShop({ username }: { username: string }) {
  const saved = useSavedShops();
  const active = saved.includes(username);
  const [error, setError] = useState("");
  function toggle() {
    if (!active && saved.length >= 50) {
      setError("Remove a saved shop to add another.");
      return;
    }
    try {
      const next = active
        ? saved.filter((name) => name !== username)
        : [username, ...saved];
      localStorage.setItem(key, next.join(","));
      window.dispatchEvent(new Event(key));
      setError("");
    } catch {
      setError("Allow browser storage to save shops.");
    }
  }
  return (
    <>
      <button
        className="save-shop"
        type="button"
        aria-pressed={active}
        title={active ? "Unsave shop" : "Save shop"}
        aria-label={`${active ? "Unsave" : "Save"} @${username}`}
        onClick={toggle}
      >
        <Heart size={19} fill={active ? "currentColor" : "none"} />
      </button>
      {error && (
        <span role="alert">
          <T>{error}</T>
        </span>
      )}
    </>
  );
}

export function ShareShop({
  path,
  title,
  product,
}: {
  path: string;
  title: string;
  product: boolean;
}) {
  const [message, setMessage] = useState("");
  const label = product ? "Share product" : "Share shop";
  async function share() {
    const url = location.origin + path;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
      setTimeout(() => setMessage(""), 2500);
    } catch {
      window.prompt("Copy link", url);
    }
  }
  return (
    <button type="button" onClick={share} aria-label={label} title={label}>
      <Share2 size={18} />
      {message && (
        <span role="status">
          <T>{message}</T>
        </span>
      )}
    </button>
  );
}
