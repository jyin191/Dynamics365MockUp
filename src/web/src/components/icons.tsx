import type { ReactElement } from "react";
import {
  Save24Regular, SaveEdit24Regular, Add24Regular, Delete24Regular, ArrowSync24Regular, Share24Regular,
  Mail24Regular, Edit24Regular, Call24Regular, Link24Regular, Flash24Regular, Play24Regular, Star24Regular,
  Print24Regular, Person24Regular, PersonAdd24Regular, Document24Regular, Checkmark24Regular, Flag24Regular,
  Open24Regular, Chat24Regular, ArrowDownload24Regular, Calendar24Regular, Send24Regular, Attach24Regular,
  Settings24Regular, Dismiss24Regular, Copy24Regular, Eye24Regular, Lightbulb24Regular, Alert24Regular,
  Home24Regular, Clock24Regular, Pin24Regular, People24Regular, Building24Regular, Money24Regular,
  Handshake24Regular, DataBarVertical24Regular, Board24Regular, Mail24Filled,
} from "@fluentui/react-icons";
import { isImageUrl } from "../editing/image";

const registry: Record<string, ReactElement> = {
  save: <Save24Regular />, saveClose: <SaveEdit24Regular />, add: <Add24Regular />, delete: <Delete24Regular />,
  refresh: <ArrowSync24Regular />, share: <Share24Regular />, mail: <Mail24Regular />, edit: <Edit24Regular />,
  call: <Call24Regular />, link: <Link24Regular />, flash: <Flash24Regular />, play: <Play24Regular />,
  star: <Star24Regular />, print: <Print24Regular />, person: <Person24Regular />, assign: <PersonAdd24Regular />,
  document: <Document24Regular />, check: <Checkmark24Regular />, flag: <Flag24Regular />, open: <Open24Regular />,
  chat: <Chat24Regular />, download: <ArrowDownload24Regular />, calendar: <Calendar24Regular />, send: <Send24Regular />,
  attach: <Attach24Regular />, settings: <Settings24Regular />, dismiss: <Dismiss24Regular />, copy: <Copy24Regular />,
  eye: <Eye24Regular />, idea: <Lightbulb24Regular />, alert: <Alert24Regular />,
  home: <Home24Regular />, recent: <Clock24Regular />, pin: <Pin24Regular />, people: <People24Regular />,
  building: <Building24Regular />, money: <Money24Regular />, handshake: <Handshake24Regular />,
  chart: <DataBarVertical24Regular />, board: <Board24Regular />, envelope: <Mail24Filled />,
};

export const iconNames = Object.keys(registry);

// Used when a command or nav item has no explicit icon: guess from its label.
const guesses: [RegExp, string][] = [
  [/save\s*(&|and)\s*close/i, "saveClose"], [/save/i, "save"], [/new|add|create/i, "add"],
  [/delete|remove/i, "delete"], [/refresh|reload/i, "refresh"], [/share/i, "share"],
  [/mail|link/i, "mail"], [/assign|owner/i, "assign"], [/edit|update/i, "edit"], [/call|phone/i, "call"],
  [/print|word|template|report/i, "print"], [/approve|qualif|activate|check|complete/i, "check"],
  [/flow|run|start|play/i, "play"], [/export|download/i, "download"], [/open|view/i, "open"],
  [/deactivate|close|cancel/i, "dismiss"], [/copy|clone|duplicate/i, "copy"], [/send/i, "send"],
  [/home/i, "home"], [/recent/i, "recent"], [/pin/i, "pin"],
];

export function iconFor(name: string | undefined, label: string, fallback = "flash", size = 20): ReactElement {
  if (isImageUrl(name)) return <img src={name} alt="" style={{ width: size, height: size, objectFit: "contain" }} />;
  const key = name && registry[name] ? name : guesses.find(([re]) => re.test(label))?.[1] ?? fallback;
  return registry[key];
}
