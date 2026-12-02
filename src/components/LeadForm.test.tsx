import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { renderToStaticMarkup } from "react-dom/server";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animateLeadEntrance, LeadForm } from "./LeadForm";

// T-168. The homepage #contact section is ink, and every piece of copy and
// every field in it is a .lead-fade. If the entrance tween starts those at
// opacity 0 and waits for a mid-viewport ScrollTrigger, a visitor who jumps
// straight to #contact sees a blank dark band until they scroll again. So the
// entrance may slide but must never hide, and must play as soon as any of the
// section is in view. Under prefers-reduced-motion: reduce it must not run.
//
// LeadForm's markup is put into a happy-dom page and the entrance LeadForm
// runs on mount is run on it, with the real gsap and ScrollTrigger; the test
// reads what the tween left on the elements. A spy on gsap.fromTo (calling
// through) also records the ScrollTrigger it was given.
//
// The markup comes from react-dom/server, rendered before the DOM exists, as
// the other component tests do. Mounting with react-dom/client instead would
// load it inside this file's DOM, and it keeps that DOM's timers after the
// DOM is removed, which stalls every story in tests/unit/stories.test.tsx.
// The DOM is removed in afterAll, so later files run without one.
//
// Whether the arrival is visible in a browser (Nav Contact, a fresh
// /#contact, a fast jump) is in tests/e2e/contact-arrival.spec.ts.

const markup = renderToStaticMarkup(<LeadForm cell="(262) 483-7932" />);

GlobalRegistrator.register({ url: "http://localhost:3000/" });
afterAll(() => GlobalRegistrator.unregister());

type Motion = "no-preference" | "reduce";

function setMotion(motion: Motion) {
  (
    window as unknown as { happyDOM: { settings: { device: { prefersReducedMotion: string } } } }
  ).happyDOM.settings.device.prefersReducedMotion = motion;
}

let cleanup: (() => void) | null = null;

afterEach(() => {
  cleanup?.();
  cleanup = null;
  document.body.innerHTML = "";
  ScrollTrigger.getAll().forEach((t) => t.kill());
  gsap.globalTimeline.resume();
});

function enter(motion: Motion) {
  setMotion(motion);
  document.body.innerHTML = markup;
  const section = document.getElementById("contact")!;
  // Hold time still, so what the elements show is the tween's starting
  // state rather than wherever the clock had got to when they are read.
  gsap.globalTimeline.pause();
  const fromTo = spyOn(gsap, "fromTo");
  const revert = animateLeadEntrance(section);
  cleanup = () => {
    revert();
    fromTo.mockRestore();
  };
  const fades = Array.from(section.querySelectorAll<HTMLElement>(".lead-fade"));
  return { fromTo, fades, section };
}

/** Inline styles as plain strings, so a failure prints values, not nodes. */
const styles = (els: HTMLElement[]) =>
  els.map((el) => ({ opacity: el.style.opacity, transform: el.style.transform }));

describe("LeadForm entrance, prefers-reduced-motion: no-preference", () => {
  test("the copy and fields are never below full opacity", () => {
    const { fades } = enter("no-preference");

    expect(fades.length).toBeGreaterThan(0);
    for (const s of styles(fades)) {
      expect(s.opacity === "" || Number(s.opacity) >= 1).toBe(true);
    }
  });

  test("they still slide in from below", () => {
    const { fromTo, fades } = enter("no-preference");

    expect(fromTo).toHaveBeenCalledTimes(1);
    // fromTo renders its starting state straight away, so before the
    // trigger plays every .lead-fade is offset down by 40px.
    for (const s of styles(fades)) {
      expect(s.transform).toContain("translate(0px, 40px)");
    }
  });

  test("the slide plays as soon as any of the section is in view", () => {
    const { fromTo, section } = enter("no-preference");

    const [targets, , to] = fromTo.mock.calls[0] as unknown as [string, gsap.TweenVars, gsap.TweenVars];
    expect(targets).toBe(".lead-fade");
    const trigger = to.scrollTrigger as ScrollTrigger.Vars;
    expect(trigger.start).toBe("top bottom");
    expect(trigger.trigger === section).toBe(true);
  });
});

describe("LeadForm entrance, prefers-reduced-motion: reduce", () => {
  test("no tween is installed and nothing is styled", () => {
    const { fromTo, fades } = enter("reduce");

    expect(fromTo).not.toHaveBeenCalled();
    expect(fades.length).toBeGreaterThan(0);
    for (const s of styles(fades)) {
      expect(s).toEqual({ opacity: "", transform: "" });
    }
  });
});
