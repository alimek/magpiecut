import { useState } from "react";
import { Button, ConnectionCard, Select, SettingSelectRow, TextField } from "../src/index.ts";

export function SettingsGallery() {
  const [delivery, setDelivery] = useState("daily");
  const [connected, setConnected] = useState(false);
  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h2 className="text-lg font-semibold">SettingSelectRow and ConnectionCard</h2>
      <div className="rounded-lg border border-border bg-card">
        <SettingSelectRow
          title="Delivery"
          hint="How often to send a report"
          value={delivery}
          onValueChange={setDelivery}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
            { value: "live", label: "Live (offline)", disabled: true },
          ]}
        />
      </div>
      <ConnectionCard
        title="Delivery service"
        hint="Use your own mail service"
        mode={{
          ariaLabel: "Protocol",
          defaultValue: "secure",
          options: [
            { value: "secure", label: "TLS" },
            { value: "start", label: "STARTTLS" },
          ],
        }}
        status={connected ? "Connected." : "Check the connection before sending."}
        tone={connected ? "positive" : "neutral"}
        action={
          <Button size="sm" onClick={() => setConnected(!connected)}>
            {connected ? "Disconnect" : "Test"}
          </Button>
        }
      >
        <TextField label="Host" placeholder="mail.example.org" />
        <TextField label="Account" />
        <TextField type="password" label="Password" />
        <Select
          label="Port"
          value="465"
          options={[{ value: "465", label: "465" }]}
          onValueChange={() => {}}
        />
      </ConnectionCard>
    </section>
  );
}
