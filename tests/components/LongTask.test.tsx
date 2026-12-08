import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LongTask from "../../src/components/organisms/LongTask/LongTask";

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  url: string;

  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  send = vi.fn<(data: string) => void>();
  close = vi.fn<() => void>();

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }
}

const startTask = async () => {
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: "Run task" }));

  const socket = MockWebSocket.instances[0];

  act(() => {
    socket.onopen?.();
  });

  return socket;
};

describe("LongTask", () => {
  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocket);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("displays the initial task state", () => {
    render(<LongTask />);

    expect(screen.getByRole("button", { name: "Run task" })).toBeEnabled();

    expect(MockWebSocket.instances).toHaveLength(0);
  });

  it("opens a WebSocket and sends a long task request", async () => {
    render(<LongTask />);

    const socket = await startTask();

    expect(socket.url).toMatch(/^wss?:\/\/.+\/ws$/);

    expect(socket.send).toHaveBeenCalledTimes(1);

    const request = JSON.parse(socket.send.mock.calls[0][0]);

    expect(request).toEqual({
      type: "long_task",
      requestId: expect.any(String),
    });

    expect(
      screen.getByRole("button", { name: "Processing..." }),
    ).toBeDisabled();

    expect(
      screen.getByText("Waiting for server response..."),
    ).toBeInTheDocument();
  });

  it("displays the result when the task completes", async () => {
    render(<LongTask />);

    const socket = await startTask();

    const request = JSON.parse(socket.send.mock.calls[0][0]);

    act(() => {
      socket.onmessage?.({
        data: JSON.stringify({
          type: "job_completed",
          requestId: request.requestId,
          result: {
            message: "Long-running job completed.",
          },
        }),
      });
    });

    expect(screen.getByText("Long-running job completed.")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Run task" })).toBeEnabled();

    expect(socket.close).toHaveBeenCalledTimes(1);

    act(() => {
      socket.onclose?.();
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ignores a response with a different request ID", async () => {
    render(<LongTask />);

    const socket = await startTask();

    act(() => {
      socket.onmessage?.({
        data: JSON.stringify({
          type: "job_completed",
          requestId: "different-request-id",
          result: {
            message: "Long-running job completed.",
          },
        }),
      });
    });

    expect(
      screen.queryByText("Long-running job completed."),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Processing..." }),
    ).toBeDisabled();

    expect(socket.close).not.toHaveBeenCalled();
  });

  it("handles WebSocket connection errors", async () => {
    render(<LongTask />);

    const socket = await startTask();

    act(() => {
      socket.onerror?.();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "WebSocket connection failed.",
    );

    expect(screen.getByRole("button", { name: "Run task" })).toBeEnabled();

    expect(socket.close).toHaveBeenCalledTimes(1);
  });

  it("handles an unexpected connection closure", async () => {
    render(<LongTask />);

    const socket = await startTask();

    act(() => {
      socket.onclose?.();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Connection closed before task completion.",
    );

    expect(screen.getByRole("button", { name: "Run task" })).toBeEnabled();
  });

  it("handles an invalid JSON response", async () => {
    render(<LongTask />);

    const socket = await startTask();

    act(() => {
      socket.onmessage?.({
        data: "invalid-json",
      });
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Invalid server response.",
    );

    expect(socket.close).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("button", { name: "Run task" })).toBeEnabled();
  });

  it("closes the WebSocket when the component unmounts", async () => {
    const { unmount } = render(<LongTask />);

    const socket = await startTask();

    unmount();

    expect(socket.close).toHaveBeenCalledTimes(1);
  });
});
