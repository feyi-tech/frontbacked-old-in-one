import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import useTools from "./index";

jest.mock("axios", () => ({
  get: jest.fn(() => new Promise(() => {})),
}));

const bankTool = {
  id: "U8SL1BvlIb1nxj4JNCNX",
  name: "Online Banking Website",
  allow_freemium: true,
  create_price: 30000,
  update_price: 200,
  create_price_is_monthly: true,
  quarterly_price: 60000,
  yearly_price: 180000,
};

const config = {
  r2Domain: "r2.frontbacked.com",
};

function ToolProbe() {
  const { loading, getTool } = useTools(config as any);
  const tool = getTool(bankTool.id);

  return (
    <div data-testid="tool-state">
      {loading ? "loading" : "ready"}:{tool?.name || "missing"}
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  delete (window as any).toolsCache;
  delete (window as any).toolsFetchPromise;
});

describe("useTools", () => {
  it("hydrates from local cache even while another tools refresh is pending", async () => {
    localStorage.setItem(
      "tools-cache-metadata",
      JSON.stringify({
        cachedData: {
          tools: [bankTool],
        },
      })
    );
    (window as any).toolsFetchPromise = new Promise(() => {});

    render(<ToolProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("tool-state").textContent).toBe(
        "ready:Online Banking Website"
      );
    });
  });
});
