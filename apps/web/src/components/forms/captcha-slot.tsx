"use client";

import { useEffect, useRef } from "react";

/**
 * Captcha provider slot (defect gap). Renders only when the site has a captcha provider configured in settings AND
 * NEXT_PUBLIC_CAPTCHA_SITE_KEY is set in the web environment. The token is passed to onToken and sent to the API,
 * which verifies it with the provider. Without a site key the form works with the honeypot and time trap only.
 */
type Provider = "TURNSTILE" | "HCAPTCHA";
const SITE_KEY = process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY ?? "";
const SCRIPTS: Record<Provider, string> = {
  TURNSTILE: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
  HCAPTCHA: "https://js.hcaptcha.com/1/api.js?render=explicit",
};

export function captchaEnabled(provider: string | null | undefined): provider is Provider {
  return Boolean(SITE_KEY) && (provider === "TURNSTILE" || provider === "HCAPTCHA");
}

export function CaptchaSlot({ provider, onToken }: { provider: string | null | undefined; onToken: (token: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = captchaEnabled(provider);
  useEffect(() => {
    if (!active || !ref.current) return;
    const p = provider as Provider;
    const w = window as unknown as Record<string, any>;
    const mount = () => {
      const api = p === "TURNSTILE" ? w.turnstile : w.hcaptcha;
      if (!api || !ref.current) return;
      api.render(ref.current, { sitekey: SITE_KEY, callback: (t: string) => onToken(t), "expired-callback": () => onToken(null), "error-callback": () => onToken(null) });
    };
    if (document.querySelector(`script[data-captcha="${p}"]`)) { mount(); return; }
    const s = document.createElement("script");
    s.src = SCRIPTS[p];
    s.async = true;
    s.defer = true;
    s.dataset.captcha = p;
    s.onload = mount;
    document.head.appendChild(s);
  }, [active, provider, onToken]);
  if (!active) return null;
  return <div ref={ref} className="min-h-[65px]" data-testid="captcha-slot" />;
}
