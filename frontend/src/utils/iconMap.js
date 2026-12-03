
import {
  ScanFace,
  UserRound,
  Users,
  Mountain,
  Box,
  Eye,
  Waves,
  Boxes,
  SunDim,
  Fingerprint,
  Scan,
  Smile,
  ScanSearch,
  Layers,
  Newspaper,
  FileCheck2,
  CheckCircle2,
  CircleHelp,
  AlertTriangle,
  MinusCircle,
  ShieldCheck,
  Bot,
  HelpCircle,
} from "lucide-react";

/**
 * VeriSight - Icon Registry
 *
 * Centralized mapping of icon names to Lucide React components.
 * Used by classification, findings, metadata and forensic panels.
 */

const ICONS = Object.freeze({
  ScanFace,
  UserRound,
  Users,
  Mountain,
  Box,
  Eye,
  Waves,
  Boxes,
  SunDim,
  Fingerprint,
  Scan,
  Smile,
  ScanSearch,
  Layers,
  Newspaper,
  FileCheck2,
  CheckCircle2,
  CircleHelp,
  AlertTriangle,
  MinusCircle,
  ShieldCheck,
  Bot,
  HelpCircle,
});

/**
 * Returns the requested Lucide icon component.
 *
 * Falls back to Scan when the name is missing or unknown.
 *
 * Usage:
 * const Icon = getIcon("ShieldCheck");
 * return <Icon size={20} />;
 */
export function getIcon(name) {
  if (typeof name !== "string" || !name.trim()) {
    return Scan;
  }

  return ICONS[name.trim()] || Scan;
}

/**
 * Checks whether an icon name exists in the registry.
 */
export function hasIcon(name) {
  return (
    typeof name === "string" &&
    Object.prototype.hasOwnProperty.call(ICONS, name.trim())
  );
}

/**
 * Returns all registered icon names.
 */
export function getAvailableIcons() {
  return Object.keys(ICONS);
}
