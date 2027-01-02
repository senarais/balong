import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModeBanner } from "@/components/mode-banner";

describe("ModeBanner", () => {
  it("shows the mode contoh label in demo mode", () => {
    render(<ModeBanner mode={{ name: "contoh", missing: ["NEXT_PUBLIC_RPC_URL"], forced: false }} />);
    expect(screen.getByText("Mode contoh")).toBeTruthy();
  });

  it("offers a way back when demo mode was picked by hand", () => {
    render(<ModeBanner mode={{ name: "contoh", missing: [], forced: true }} />);
    const button = screen.getByRole("button", { name: "Back to live mode" });
    expect(button.closest("form")?.getAttribute("action")).toBe("/mode");
    expect((button.closest("form")?.querySelector("input[name=set]") as HTMLInputElement).value).toBe("asli");
  });

  it("offers demo mode in live mode", () => {
    render(<ModeBanner mode={{ name: "asli", missing: [], forced: false }} />);
    const button = screen.getByRole("button", { name: "Open demo mode" });
    expect((button.closest("form")?.querySelector("input[name=set]") as HTMLInputElement).value).toBe("contoh");
  });
});
