"use client";
import { useState } from "react";
import { Slider } from "@funstack/ui/slider";
import { DemoActionErrors } from "./DemoActionErrors.js";
import { fakeSave } from "./fake-api.js";

// Uncontrolled, saved on release. The thumb follows the pointer (urgent); the save runs once per
// gesture in valueCommitAction (800 ms, data-pending on the Root and the thumb). With failures on,
// the save rejects: the thumb slides back to where the gesture started, and the message
// shows below. The save goes in valueCommitAction, never in valueChangeAction (every step).
export function SliderVolume() {
  const [fail, setFail] = useState(false);
  return (
    <div className="demo-stack">
      <label className="demo-field">
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
        Make the save fail
      </label>
      <DemoActionErrors>
        <Slider.Root
          className="demo-slider"
          defaultValue={40}
          valueCommitAction={(next) => fakeSave(`volume ${next}`, { fail })}
          getAriaValueText={(v) => `${v} percent`}
        >
          <div className="demo-slider-head">
            <Slider.Label className="demo-slider-label">Volume</Slider.Label>
            <Slider.Value>
              {({ value, pending }) => `${value}%${pending ? " · saving…" : ""}`}
            </Slider.Value>
          </div>
          <Slider.Track className="demo-slider-track">
            <Slider.Indicator className="demo-slider-fill" />
            <Slider.Thumb className="demo-slider-thumb" />
          </Slider.Track>
        </Slider.Root>
      </DemoActionErrors>
    </div>
  );
}
