// What every lead form reports about itself (T-243), one helper per event so
// each form sends the same shape:
//
// - lead_form_start: the first focus or input, once per form on a page view.
// - lead_form_step: a step of a form that takes more than one, done.
// - lead_form_submit: a submit that passed the form's own checks.
// - lead_form_error: a submit that did not go through, and why.
// - formContext(): the form_id, placement and last CTA every success event
//   carries beside its own fields.
//
// No event carries what was typed: a refused field is named, never its value.
// GA4 is sent only lead_form_start and lead_form_error, through track()'s
// allow-list; the step and the submit stay in tracking_events.

import { lastCta } from "./attribution";
import type { AnyFormPlacement, FormId } from "./form-ids";
import { track, type FormContext, type FormErrorType, type FormStepName } from "./track";

export function leadFormStart(form: FormId, placement: AnyFormPlacement, hasPrefill: boolean): void {
  track({
    event: "lead_form_start",
    properties: { form_id: form, placement, has_prefill: hasPrefill },
  });
}

export function leadFormStep(form: FormId, step: FormStepName, index: number): void {
  track({
    event: "lead_form_step",
    properties: { form_id: form, step_name: step, step_index: index },
  });
}

export function leadFormSubmit(form: FormId, placement: AnyFormPlacement, step?: FormStepName): void {
  track({
    event: "lead_form_submit",
    properties: { form_id: form, placement, ...(step ? { step_name: step } : {}) },
  });
}

export function leadFormError(form: FormId, errorType: FormErrorType, field?: string): void {
  track({
    event: "lead_form_error",
    properties: { form_id: form, error_type: errorType, ...(field ? { field } : {}) },
  });
}

/** A form's own check refused the submit: name the first field it refused. */
export function leadFormInvalid(form: FormId, errors: Record<string, unknown>): void {
  leadFormError(form, "validation", firstInvalidField(errors));
}

/**
 * The first field a form's check refused, by its name in the form: the first
 * on the page when the errors hold their elements, as react-hook-form's do,
 * since its schema may list the fields in another order.
 */
export function firstInvalidField(errors: Record<string, unknown>): string | undefined {
  const refused = Object.keys(errors).filter((key) => errors[key] !== undefined);
  const elementOf = (key: string): Node | null => {
    const ref = (errors[key] as { ref?: unknown } | null)?.ref;
    return typeof Node !== "undefined" && ref instanceof Node ? ref : null;
  };
  return refused.reduce<string | undefined>((first, key) => {
    if (first === undefined) return key;
    const a = elementOf(first);
    const b = elementOf(key);
    if (!a || !b) return first;
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? key : first;
  }, undefined);
}

/** What a success event carries for the form that sent it. */
export function formContext(form: FormId, placement: AnyFormPlacement): FormContext {
  const cta = typeof window === "undefined" ? null : lastCta();
  return { form_id: form, placement, ...(cta ? { cta_id: cta.cta_id } : {}) };
}

// The forms that have sent lead_form_start, each with the page it was sent
// on. Keyed by the form element, so a form drawn again is a new instance.
const started = new WeakMap<EventTarget, string>();

/**
 * The handler a form puts on its onFocus and onInput: it sends
 * lead_form_start the first time either fires, and again only on another
 * page, as when a footer form outlives a client side navigation.
 * `hasPrefill` may be a function, read when the event is sent.
 */
export function onLeadFormStart(
  form: FormId,
  placement: AnyFormPlacement,
  hasPrefill: boolean | (() => boolean) = false,
): (e: { currentTarget: EventTarget }) => void {
  return (e) => {
    const page = window.location.pathname;
    if (started.get(e.currentTarget) === page) return;
    started.set(e.currentTarget, page);
    leadFormStart(form, placement, typeof hasPrefill === "function" ? hasPrefill() : hasPrefill);
  };
}
