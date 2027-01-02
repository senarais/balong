import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SiteFooter } from "@/components/site-footer";

describe("SiteFooter", () => {
  afterEach(cleanup);

  it("links every page and the source code", () => {
    render(<SiteFooter />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["Overview", "Swap", "History", "Source code"]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/", "/swap", "/history", "https://github.com/senarais/balong"]);
  });

  it("keeps the prototype notice", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/Not an offer to buy or sell securities/)).toBeTruthy();
  });
});
