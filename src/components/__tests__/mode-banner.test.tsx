import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModeBanner } from "@/components/mode-banner";

describe("ModeBanner", () => {
  it("shows the Demo mode label in demo mode", () => {
    render(<ModeBanner mode={{ name: "demo", missing: ["NEXT_PUBLIC_RPC_URL"], forced: false }} />);
    expect(screen.getByText("Demo mode")).toBeTruthy();
  });

  it("offers a way back when demo mode was picked by hand", () => {
    render(<ModeBanner mode={{ name: "demo", missing: [], forced: true }} />);
    const button = screen.getByRole("button", { name: "Back to live mode" });
    expect(button.closest("form")?.getAttribute("action")).toBe("/mode");
    expect((button.closest("form")?.querySelector("input[name=set]") as HTMLInputElement).value).toBe("live");
  });

  it("offers demo mode in live mode", () => {
    render(<ModeBanner mode={{ name: "live", missing: [], forced: false }} />);
    const button = screen.getByRole("button", { name: "Open demo mode" });
    expect((button.closest("form")?.querySelector("input[name=set]") as HTMLInputElement).value).toBe("demo");
  });
});
