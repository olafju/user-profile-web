import { useEffect, useRef, useState } from "react";
import API_URL from "../../../api/config";
import Button from "../../atoms/Button/Button";
import "./LongTask.css";

type TaskStatus = "idle" | "loading" | "success" | "error";

type TaskResponse = {
  type: string;
  requestId: string;
  result?: {
    message: string;
  };
};

const getWebSocketUrl = () => {
  const url = new URL("/ws", API_URL);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

  return url.toString();
};

function LongTask() {
  const [status, setStatus] = useState<TaskStatus>("idle");
  const [message, setMessage] = useState("");

  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    };
  }, []);

  const handleStartTask = () => {
    if (socketRef.current) {
      return;
    }

    setStatus("loading");
    setMessage("Waiting for server response...");

    const requestId = crypto.randomUUID();
    const socket = new WebSocket(getWebSocketUrl());

    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          type: "long_task",
          requestId,
        }),
      );
    };

    socket.onmessage = (event) => {
      if (socketRef.current !== socket) {
        return;
      }

      try {
        const response: TaskResponse = JSON.parse(event.data);

        if (
          response.type === "job_completed" &&
          response.requestId === requestId &&
          typeof response.result?.message === "string"
        ) {
          setStatus("success");
          setMessage(response.result.message);

          socketRef.current = null;
          socket.close();
        }
      } catch {
        setStatus("error");
        setMessage("Invalid server response.");

        socketRef.current = null;
        socket.close();
      }
    };

    socket.onerror = () => {
      if (socketRef.current !== socket) {
        return;
      }

      setStatus("error");
      setMessage("WebSocket connection failed.");

      socketRef.current = null;
      socket.close();
    };

    socket.onclose = () => {
      if (socketRef.current === socket) {
        socketRef.current = null;

        setStatus("error");
        setMessage("Connection closed before task completion.");
      }
    };
  };

  return (
    <section className="long-task">
      <h2>Long taskk</h2>

      <Button onClick={handleStartTask} disabled={status === "loading"}>
        {status === "loading" ? "Processing..." : "Run task"}
      </Button>

      {message && (
        <p
          role={status === "error" ? "alert" : "status"}
          className={`long-task__message long-task__message--${status}`}
        >
          {message}
        </p>
      )}
    </section>
  );
}

export default LongTask;
