import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";
import DownloadType from "./index";

const bankTool = {
  id: "U8SL1BvlIb1nxj4JNCNX",
  allow_freemium: true,
  create_price: 30000,
  update_price: 200,
  create_price_is_monthly: true,
  quarterly_price: 60000,
  yearly_price: 180000,
};

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

describe("DownloadType", () => {
  it("shows renewal options for monthly tools that have quarterly and yearly prices", async () => {
    render(
      <ChakraProvider>
        <DownloadType
          config={{ appName: "FrontBacked" } as any}
          title="Update Cost"
          toolId={bankTool.id}
          onGetTool={() => bankTool as any}
          updateMessage="Update the bank account."
          freeTitle="Test Bank Account(Free)."
          freeMessage="Download test bank account."
          paidTitle="Clean Bank Account(₦{PRICE})"
          paidMessage="Renew clean bank account for {PRICE}."
          renewSubscription
          isFreemium={false}
          onSuccess={jest.fn()}
          onError={jest.fn()}
        />
      </ChakraProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/for 1 month/i).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/for 3 months/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/for 1 year/i).length).toBeGreaterThan(0);
  });
});
