"use client";
import { useState } from "react";
import { Button } from "@funstack/ui/button";
import { Form } from "@funstack/ui/form";
import { fakeSave } from "./fake-api.js";

interface Message {
  readonly id: string;
  readonly text: string;
  readonly status: "sending" | "sent" | "failed";
}

const newDraft = () => ({ id: crypto.randomUUID(), text: "" });

// Send several messages quickly: the field is empty at once, and the messages arrive in order. A
// message that contains "fail" is refused the first time.
export function FieldChat() {
  const [messages, setMessages] = useState<readonly Message[]>([]);
  const [draft, setDraft] = useState({ id: "first", text: "" });

  const setStatus = (id: string, status: Message["status"]) =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, status } : m)));

  async function deliver(id: string, fail: boolean) {
    setStatus(id, "sending");
    try {
      await fakeSave("the message", { fail });
      setStatus(id, "sent");
    } catch {
      setStatus(id, "failed"); // shown at the message, so the provider needs no error
    }
  }

  return (
    <div className="demo-stack">
      <ul className="demo-chat" role="log" aria-label="Conversation">
        {messages.map((m) => (
          <li key={m.id} data-status={m.status}>
            {m.text} <small>{m.status}</small>
            {m.status === "failed" && (
              <Button className="demo-button" action={() => deliver(m.id, false)}>
                Send again
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Form.Root
        autoReset={false}
        render={
          <form
            onSubmit={() => {
              setMessages((all) => [...all, { ...draft, status: "sending" }]);
              setDraft(newDraft());
            }}
          />
        }
        action={(data) => {
          // A real app sends the text here.
          const fail = String(data.get("text")).includes("fail");
          return deliver(String(data.get("id")), fail);
        }}
        className="demo-row"
      >
        <input type="hidden" name="id" value={draft.id} />
        <input
          name="text"
          aria-label="Message"
          autoComplete="off"
          required
          className="demo-input"
          value={draft.text}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
        />
        <Form.Submit className="demo-button demo-primary">Send</Form.Submit>
      </Form.Root>
    </div>
  );
}
