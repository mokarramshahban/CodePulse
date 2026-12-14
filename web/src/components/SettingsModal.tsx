"use client";

import { useState } from "react";
import { testSettings } from "@/lib/api";
import {
  ByokSettings,
  ProviderType,
  SettingsTestResponse,
} from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  initialSettings: ByokSettings;
  onClose: () => void;
  onSave: (settings: ByokSettings) => void;
  onClear: () => void;
}

export function SettingsModal({
  open,
  initialSettings,
  onClose,
  onSave,
  onClear,
}: SettingsModalProps) {
  const [provider, setProvider] = useState<ProviderType>(
    initialSettings.provider
  );
  const [apiKey, setApiKey] = useState(initialSettings.apiKey);
  const [model, setModel] = useState(initialSettings.model);
  const [baseUrl, setBaseUrl] = useState(initialSettings.baseUrl);
  const [verified, setVerified] = useState(initialSettings.verified);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<SettingsTestResponse | null>(
    null
  );

  if (!open) return null;

  const needsKey =
    provider === "gemini" || provider === "openai" || provider === "anthropic";
  const keyMissing = needsKey && apiKey.trim().length === 0;
  const baseUrlInvalid =
    provider === "openai_compatible" &&
    !/^https?:\/\/.+/i.test(baseUrl.trim());
  const isInvalid = keyMissing || baseUrlInvalid;

  const current: ByokSettings = {
    provider,
    apiKey: apiKey.trim(),
    model: model.trim(),
    baseUrl: baseUrl.trim(),
    verified,
  };

  const handleTest = async () => {
    if (isInvalid) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testSettings(current);
      setTestResult(res);
      setVerified(res.ok);
    } catch (err) {
      setVerified(false);
      setTestResult({
        ok: false,
        provider,
        message: err instanceof Error ? err.message : "Connection test failed",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Settings · Manage API Provider
            </h2>
            <p className="text-xs text-zinc-400">
              Bring Your Own Key (BYOK) for embeddings &amp; chat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="provider-select"
              className="block text-xs font-medium text-zinc-300"
            >
              Provider
            </label>
            <select
              id="provider-select"
              value={provider}
              onChange={(e) => {
                setProvider(e.target.value as ProviderType);
                setVerified(false);
                setTestResult(null);
              }}
              className="mt-1.5 w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="mock">Mock (Local Demo)</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI (GPT)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai_compatible">Custom (OpenAI-Compatible)</option>
            </select>
          </div>

          {provider === "openai_compatible" && (
            <div>
              <label
                htmlFor="base-url-input"
                className="block text-xs font-medium text-zinc-300"
              >
                Base URL
              </label>
              <input
                id="base-url-input"
                type="text"
                value={baseUrl}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  setVerified(false);
                  setTestResult(null);
                }}
                placeholder="https://openrouter.ai/api/v1"
                className="mt-1.5 w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
              {baseUrlInvalid && (
                <p className="mt-1 text-[11px] text-amber-400">
                  Enter a valid http:// or https:// Base URL.
                </p>
              )}
            </div>
          )}

          {provider !== "mock" && (
            <>
              <div>
                <label
                  htmlFor="api-key-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  API Key
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="api-key-input"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setVerified(false);
                      setTestResult(null);
                    }}
                    placeholder={
                      provider === "gemini" ? "AIza..." : "sk-..."
                    }
                    className="flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                  >
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
                {keyMissing && (
                  <p className="mt-1 text-[11px] text-amber-400">
                    API key is required for {provider}.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="model-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Model Override{" "}
                  <span className="text-zinc-500">(optional)</span>
                </label>
                <input
                  id="model-input"
                  type="text"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setVerified(false);
                  }}
                  placeholder={
                    provider === "gemini"
                      ? "gemini-3.5-flash-lite"
                      : provider === "anthropic"
                        ? "claude-sonnet-4-5"
                        : "gpt-4o-mini"
                  }
                  className="mt-1.5 w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <p className="rounded-md border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-[11px] text-zinc-400">
            Stored locally in your browser only. Sent per-request and never
            saved on the server.
          </p>

          {testResult && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                testResult.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {testResult.message}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2 border-t border-zinc-800 pt-4">
          <button
            type="button"
            onClick={() => {
              onClear();
              setProvider("mock");
              setApiKey("");
              setModel("");
              setBaseUrl("");
              setVerified(false);
              setTestResult(null);
            }}
            className="rounded-md border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 cursor-pointer"
          >
            Clear Key
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || isInvalid}
              className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
            >
              {testing ? "Testing..." : "Test Connection"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isInvalid) return;
                onSave(current);
                onClose();
              }}
              disabled={isInvalid}
              className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
            >
              Save Locally
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
