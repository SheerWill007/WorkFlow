import { GATES } from "./timeline";

/**
 * Tags the scene pins to things in the drawing: when each shows (scroll progress), and
 * where its text sits, in pixels from the point it marks. The page renders the tags;
 * the scene works out where they go every frame.
 */
export const CALLOUTS = [
  { id: "cargo", text: "Project", at: [-92, -34], show: [-1, 0.055] },
  { id: "tractor", text: "Team", at: [72, -30], show: [-1, 0.055] },
  { id: "partCab", text: "Team of 6", at: [66, -34], show: [0.095, 0.15] },
  { id: "partTrailer", text: "Budget ₹4.8L", at: [-88, 58], show: [0.095, 0.145] },
  { id: "partCargo", text: "Due 14 Mar", at: [-104, -34], show: [0.095, 0.17] },
  ...GATES.map((gate) => ({ id: gate.id, text: gate.label, at: [58, -40], gate, show: [0.4, 0.725] })),
  { id: "mapPlan", text: "01 Plan", at: [0, -44], show: [0.95, 2] },
  { id: "mapExecute", text: "02 Execute", at: [64, 0], show: [0.95, 2] },
  { id: "mapBill", text: "03 Bill", at: [0, -44], show: [0.95, 2] },
];
