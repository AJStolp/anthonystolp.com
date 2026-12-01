import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { isLocalPhoto, PropertyPhoto } from "./PropertyPhoto";

describe("isLocalPhoto", () => {
  test("a file in public/ is local", () => {
    expect(isLocalPhoto("/properties/x.jpg")).toBe(true);
  });

  test("an https URL is not local", () => {
    expect(isLocalPhoto("https://example-bucket.s3.amazonaws.com/x.jpg")).toBe(
      false,
    );
  });

  test("a protocol relative URL is not local, though it starts with a slash", () => {
    expect(isLocalPhoto("//cdn.example.com/x.jpg")).toBe(false);
  });

  test("a local path with a query string is not local", () => {
    expect(isLocalPhoto("/properties/x.jpg?v=2")).toBe(false);
  });
});

describe("PropertyPhoto", () => {
  const render = (src: string, eager = false) =>
    renderToStaticMarkup(
      <PropertyPhoto
        src={src}
        alt="521 Alta Loma Dr"
        sizes="100vw"
        className="object-cover"
        eager={eager}
      />,
    );

  test("a local photo is served resized through the image optimizer", () => {
    const html = render("/properties/521-alta-loma.jpg");
    expect(html).toContain(
      `src="/_next/image?url=${encodeURIComponent("/properties/521-alta-loma.jpg")}`,
    );
    expect(html).toContain("srcSet=");
    expect(html).toContain('sizes="100vw"');
  });

  test("a remote photo is left as a plain img on its own URL", () => {
    const url = "https://example-bucket.s3.amazonaws.com/521.jpg";
    const html = render(url);
    expect(html).toContain(`src="${url}"`);
    expect(html).not.toContain("/_next/image");
  });

  test("an eager photo is not lazy loaded on either path", () => {
    const local = render("/properties/521-alta-loma.jpg", true);
    expect(local).toContain('rel="preload"');
    expect(local).not.toContain('loading="lazy"');
    expect(render("https://example.com/521.jpg", true)).toContain(
      'loading="eager"',
    );
  });

  test("a photo below the fold is lazy loaded on either path", () => {
    expect(render("/properties/521-alta-loma.jpg")).toContain('loading="lazy"');
    expect(render("https://example.com/521.jpg")).toContain('loading="lazy"');
  });
});
