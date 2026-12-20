// Lets Next prefetch the trips layout, so the Trips tab and opening a trip no longer wait for the
// server. The sidebar lives in the layout and stays visible; only the main pane is blank meanwhile.
export default function Loading() {
  return <div className="flex-1" />;
}
