import { useState } from "react";
import {
  Button,
  ChatColumn,
  ChatQuestion,
  ChatShot,
  ChatShots,
  ChatStep,
  ChatSteps,
  ChevronDownIcon,
  Menu,
  MessageField,
  Select,
} from "../src/index.ts";
import type { ConversationMessage } from "../src/index.ts";
import { SceneArt } from "./artwork.tsx";

function Picker({ source = false }: { readonly source?: boolean }) {
  const options = source ? ["Whole library", "Lofoten 2026"] : ["Claude Code, Opus", "Codex"];
  const [value, setValue] = useState(options[0] ?? "");
  return (
    <Select
      embedded
      className="w-44 max-w-full"
      ariaLabel={source ? "Source" : "Model"}
      options={options.map((label) => ({ label, value: label }))}
      value={value}
      onValueChange={setValue}
    />
  );
}

function Composer({
  start = false,
  disabledReason,
  sendDisabled = false,
  onSend,
  onStop,
}: {
  readonly start?: boolean;
  readonly disabledReason?: string;
  readonly sendDisabled?: boolean;
  readonly onSend: (text: string) => void;
  readonly onStop?: () => void;
}) {
  const [value, setValue] = useState(
    start
      ? "A minute and a half from our Lofoten trip. Start calm on the road, then the hike, and finish by the campfire. My daughter’s laugh has to be in it. Vertical, for the phone."
      : "",
  );
  return (
    <MessageField
      size={start ? "start" : "chat"}
      ariaLabel={start ? "First message" : "Message"}
      placeholder={start ? "What film are we making?" : "Answer, or ask for something else"}
      value={value}
      onValueChange={setValue}
      model={<Picker />}
      source={start ? <Picker source /> : null}
      sendLabel="Send"
      sendDisabled={sendDisabled}
      onSend={(text) => {
        onSend(text);
        setValue("");
      }}
      {...(disabledReason ? { disabledReason } : null)}
      {...(onStop ? { stop: { label: "Stop", onClick: onStop } } : null)}
    />
  );
}

const history: Array<ConversationMessage> = Array.from({ length: 500 }, (_, i) => ({
  id: String(i),
  role: i % 2 ? "assistant" : "user",
  text: i % 2 ? `Version ${(i + 1) / 2} is ready.` : "Can you make the opening shorter?",
}));

const choices = [
  {
    value: "fire",
    label: "By the campfire",
    detail: "1:12–1:15",
    picture: <SceneArt seed={2} variant="campfire" />,
  },
  {
    value: "boat",
    label: "On the boat",
    detail: "0:05–0:07",
    picture: <SceneArt seed={5} variant="coast" />,
  },
];

function ConversationDemo({
  changed,
  notify,
}: {
  readonly changed: boolean;
  readonly notify: (text: string) => void;
}) {
  const [answer, setAnswer] = useState<string | null>();
  const [messages, setMessages] = useState<Array<ConversationMessage>>([]);
  const [working, setWorking] = useState(false);
  const [long, setLong] = useState(false);
  const shots = (ranges: Array<string>) => (
    <ChatShots>
      {ranges.map((range, i) => (
        <ChatShot
          key={range}
          picture={<SceneArt seed={i + 1} />}
          range={range}
          label={`Shot ${i + 1}`}
          onClick={() => notify(`Preview ${range}`)}
        />
      ))}
    </ChatShots>
  );
  const initial: Array<ConversationMessage> = changed
    ? [
        {
          id: "prompt",
          role: "user",
          text: "Slow down the ridge, make the fire warmer and go into the aurora more softly",
        },
        {
          id: "steps",
          role: "assistant",
          content: (
            <ChatSteps>
              <ChatStep
                status="done"
                statusLabel="Done"
                label="Changed 4 shots in 19 seconds"
                detail="Looked at the ridge, the mug and the campfire"
              />
            </ChatSteps>
          ),
        },
        {
          id: "changes",
          role: "assistant",
          heading: "Version 2 is ready: 1:21",
          changes: [
            {
              id: "speed",
              text: "The ridge plays at half speed. It uses 0:03 to 0:08 of the video.",
              changed: true,
            },
            { id: "color", text: "Mug and Campfire are warmer.", changed: true },
            { id: "fade", text: "Campfire fades into Aurora over one second.", changed: true },
            { id: "rest", text: "The other eight shots are the same." },
          ],
          actions: [
            { id: "back", label: "Back to version 1", onClick: () => notify("Back to version 1") },
          ],
        },
        { id: "ask", role: "user", text: "Did you leave out anything good?" },
        {
          id: "reply",
          role: "assistant",
          text: "Three strong moments. The gull could open the harbor. The other two repeat the beach.",
          content: shots(["0:02–0:06", "0:30–0:38", "0:12–0:19"]),
          actions: [{ id: "add", label: "Add the gull", onClick: () => notify("Added the gull") }],
        },
      ]
    : [
        {
          id: "prompt",
          role: "user",
          text: "A minute and a half from our Lofoten trip. Start calm on the road, then the hike, and finish by the campfire. My daughter’s laugh has to be in it.",
        },
        {
          id: "steps",
          role: "assistant",
          content: (
            <ChatSteps>
              <ChatStep
                status="done"
                statusLabel="Done"
                label="Searched the library"
                detail="Road, hike, campfire, laughter: 63 moments in 38 files"
              />
              <ChatStep
                status="done"
                statusLabel="Done"
                label="Looked closer at 12 moments"
                detail="To find the exact start and end"
              />
              <ChatStep status="done" statusLabel="Done" label="Chose 11 shots from 10 files">
                {shots(["0:20–0:29", "0:04–0:13", "0:03–0:13", "0:41–0:51"])}
              </ChatStep>
              {answer === undefined ? (
                <ChatStep
                  status="running"
                  statusLabel="Running"
                  label="Placing shots on the timeline, 7 of 11"
                />
              ) : (
                <ChatStep status="done" statusLabel="Done" label="Placed 11 shots" />
              )}
            </ChatSteps>
          ),
        },
        {
          id: "question",
          role: "assistant",
          content: (
            <ChatQuestion
              question="I hear a laugh in two videos. Which one do you want?"
              choices={choices}
              decideLabel="You decide"
              onAnswer={setAnswer}
              {...(answer !== undefined ? { answer } : null)}
            />
          ),
        },
      ];
  const send = (text: string) => {
    setMessages([...messages, { id: `request-${messages.length}`, role: "user", text }]);
    setWorking(true);
  };
  const stop = () => {
    setWorking(false);
    setMessages([
      ...messages,
      {
        id: `stop-${messages.length}`,
        role: "assistant",
        content: (
          <ChatSteps>
            <ChatStep status="stopped" statusLabel="Stopped" label="Search stopped" />
          </ChatSteps>
        ),
      },
    ]);
  };
  const pending: ConversationMessage = {
    id: "working",
    role: "assistant",
    content: (
      <ChatSteps>
        <ChatStep status="running" statusLabel="Running" label="Searching the library" />
      </ChatSteps>
    ),
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setLong(!long)}>
          {long ? "Show example" : "Load 500 messages"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setMessages([]);
            setWorking(false);
            setAnswer(undefined);
            setLong(false);
          }}
        >
          Reset
        </Button>
      </div>
      <div className="h-213 w-full max-w-120">
        <ChatColumn
          announcement={messages.at(-1)?.text ?? ""}
          title="Lofoten 2026"
          titleControl={
            <Menu
              trigger={
                <Button size="sm" variant="ghost" trailingIcon={<ChevronDownIcon size={13} />}>
                  Lofoten 2026
                </Button>
              }
              items={["New film", "Rename film", "Delete film"].map((label) => ({
                kind: "item",
                label,
                value: label,
              }))}
              onAction={notify}
            />
          }
          jumpToLatestLabel="Jump to latest"
          headerActions={
            <Button size="sm" onClick={() => notify("Version history")}>
              {changed ? "Version 2" : "First version"}
            </Button>
          }
          messages={[...(long ? history : initial), ...messages, ...(working ? [pending] : [])]}
          footer={<Composer onSend={send} {...(working ? { onStop: stop } : null)} />}
        />
      </div>
    </div>
  );
}

export function ChatGallery({ notify }: { readonly notify: (text: string) => void }) {
  const [answer, setAnswer] = useState<string | null>("short");
  return (
    <section id="chat" className="flex scroll-mt-16 flex-col gap-4">
      <h2 className="border-b border-border-subtle pb-2 text-lg font-semibold">
        Chat and first message
      </h2>
      <div className="max-w-180">
        <Composer start onSend={notify} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ConversationDemo changed={false} notify={notify} />
        <ConversationDemo changed notify={notify} />
      </div>
      <div className="grid gap-5 rounded-lg bg-sidebar p-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <ChatSteps>
            <ChatStep
              status="failed"
              statusLabel="Failed"
              label="Couldn’t open the file"
              detail="Connect the disk and try again."
            />
            <ChatStep
              status="stopped"
              statusLabel="Stopped"
              label="Stopped after checking 12 items"
            />
          </ChatSteps>
          <ChatQuestion
            question="How long should it be?"
            choices={[
              { value: "short", label: "One minute" },
              { value: "long", label: "Two minutes" },
            ]}
            decideLabel="You decide"
            answer={answer}
            onAnswer={setAnswer}
          />
        </div>
        <div className="flex flex-col gap-3">
          <Composer
            disabledReason="Finish describing the library to start a film."
            onSend={notify}
          />
          <p className="text-sm text-secondary">You can write while the model connects.</p>
          <Composer sendDisabled onSend={notify} />
        </div>
      </div>
    </section>
  );
}
