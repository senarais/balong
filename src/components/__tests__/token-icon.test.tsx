import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TokenIcon, tokenLogo } from "@/components/token-icon";

describe("TokenIcon", () => {
  it("shows the real logo for a listed token", () => {
    const { container } = render(<TokenIcon symbol="NVDAx" />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/logos/tokens/NVDAx.svg");
    expect(img?.getAttribute("aria-hidden")).toBe("true");
  });

  it("never gives a look-alike symbol the real logo", () => {
    for (const s of ["NVDAX", "nvdaon", "NVDAd", "FAKE", "toString", "__proto__"]) {
      expect(tokenLogo(s)).toBeUndefined();
      const { container } = render(<TokenIcon symbol={s} />);
      expect(container.querySelector("img")).toBeNull();
    }
  });

  it("keeps the initials badge for a token without a logo", () => {
    const { container } = render(<TokenIcon symbol="MSFTon" />);
    expect(container.textContent).toBe("MS");
  });
});
