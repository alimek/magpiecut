import { Button, LogoMark } from "@magpiecut/ui";

export const App = () => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-8 text-ink">
    <LogoMark size={72} />
    <h1 className="m-0 text-2xl font-semibold">What film are we making?</h1>
    <Button variant="primary">New film</Button>
  </main>
);
