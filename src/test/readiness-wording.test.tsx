import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { ReadinessCard, ReadyLine } from "@/components/readiness";

const INFO =
  "Measures whether the CRM data is good enough for HubSpot's AI agents (Breeze) to work reliably. Agent setup itself happens in HubSpot.";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

function renderDashboardCard(score: number) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(["latest-scan", "profile-score", "s1", "overall"], score);
  return render(
    <QueryClientProvider client={qc}>
      <ReadinessCard latest={{ id: "s1", overall_score: score, finished_at: null }} previous={undefined} profile="overall" onProfile={() => {}} />
    </QueryClientProvider>,
  );
}

async function expectAccessibleTooltip() {
  const btn = screen.getByRole("button", { name: /about this threshold/i });
  expect(btn).toHaveAccessibleName(`About this threshold: ${INFO}`);
  await act(async () => { fireEvent.focus(btn); });
  const tip = await screen.findByRole("tooltip");
  expect(tip).toHaveTextContent(INFO);
}

describe("Consultant dashboard readiness card", () => {
  it("shows the threshold wording and ready status at 65 or above", async () => {
    renderDashboardCard(70);
    expect(screen.getByText(/Data ready for AI agents at/)).toHaveTextContent("Data ready for AI agents at 65");
    expect(screen.getByText("Data ready for AI agents")).toBeInTheDocument();
    expect(screen.queryByText(/Agent-ready threshold/)).not.toBeInTheDocument();
    await expectAccessibleTooltip();
  });

  it("shows not-ready status below 65", () => {
    renderDashboardCard(64);
    expect(screen.getByText("Not ready for AI agents yet")).toBeInTheDocument();
    expect(screen.queryByText(/^Ready$|^Not ready yet$/)).not.toBeInTheDocument();
  });
});

describe("Client portal ready line", () => {
  it("shows the same wording and tooltip", async () => {
    const { container } = render(<ReadyLine score={50} />);
    expect(within(container).getByText(/Data ready for AI agents at/)).toHaveTextContent("Data ready for AI agents at 65");
    expect(within(container).getByText("Not ready for AI agents yet")).toBeInTheDocument();
    await expectAccessibleTooltip();
  });

  it("shows only the threshold line when there is no scan", () => {
    render(<ReadyLine score={null} />);
    expect(screen.queryByText("Data ready for AI agents")).not.toBeInTheDocument();
    expect(screen.queryByText("Not ready for AI agents yet")).not.toBeInTheDocument();
  });
});
