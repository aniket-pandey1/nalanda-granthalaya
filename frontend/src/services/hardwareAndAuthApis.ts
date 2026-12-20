/**
 * Browser Hardware & Passwordless Authentication Helpers:
 * - #40 WebUSB / WebSerial ESC/POS Thermal Receipt Generator & Dispatcher
 * - #42 WebAuthn Passkey Enrollment & Challenge Assertion
 */

export interface EscPosReceiptData {
  libraryName: string;
  receiptType: 'CHECKOUT' | 'TRANSIT_SLIP' | 'STUDY_POD';
  memberName: string;
  memberCode: string;
  itemTitle: string;
  barcode: string;
  branch: string;
  dueDateLabel: string;
  transactionId: string;
}

export function buildEscPosPlainPreview(data: EscPosReceiptData): string {
  const divider = '--------------------------------';
  return [
    data.libraryName.toUpperCase(),
    `${data.receiptType.replace('_', ' ')} RECEIPT`,
    divider,
    `Patron : ${data.memberName} (${data.memberCode})`,
    `Branch : ${data.branch}`,
    `Item   : ${data.itemTitle.slice(0, 32)}`,
    `Code   : ${data.barcode}`,
    `Due    : ${data.dueDateLabel}`,
    `Ref    : ${data.transactionId.slice(0, 12)}`,
    divider,
    `Printed ${new Date().toLocaleString('en-IN')}`,
    'Thank you for reading with Nalanda!',
  ].join('\n');
}

/**
 * Generates raw ESC/POS binary bytes (`ESC @`, centered header, bold title, cut `GS V 1`)
 * compatible with 58mm/80mm Epson & Xprinter thermal USB/Serial receipt printers.
 */
export function buildEscPosBinaryBuffer(data: EscPosReceiptData): Uint8Array {
  const encoder = new TextEncoder();
  const textBytes = encoder.encode(`${buildEscPosPlainPreview(data)}\n\n\n`);
  const initCmd = [0x1b, 0x40]; // ESC @ initialize
  const alignLeft = [0x1b, 0x61, 0x00]; // ESC a 0
  const partialCut = [0x1d, 0x56, 0x01]; // GS V 1
  const out = new Uint8Array(initCmd.length + alignLeft.length + textBytes.length + partialCut.length);
  out.set(initCmd, 0);
  out.set(alignLeft, initCmd.length);
  out.set(textBytes, initCmd.length + alignLeft.length);
  out.set(partialCut, initCmd.length + alignLeft.length + textBytes.length);
  return out;
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

interface ExperimentalUsbDevice {
  open: () => Promise<void>;
  selectConfiguration: (num: number) => Promise<void>;
  claimInterface: (num: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<unknown>;
  close: () => Promise<void>;
}

/**
 * Sends raw ESC/POS receipt bytes over WebUSB to a user-selected thermal receipt printer.
 */
export async function printViaWebUsb(data: EscPosReceiptData): Promise<void> {
  const nav = navigator as Navigator & {
    usb?: {
      requestDevice: (opts: { filters: Array<Record<string, number>> }) => Promise<ExperimentalUsbDevice>;
    };
  };
  if (!nav.usb) {
    throw new Error('WebUSB is unavailable in this browser. Use Chromium (Chrome/Edge) over HTTPS.');
  }
  const device = await nav.usb.requestDevice({ filters: [] });
  await device.open();
  await device.selectConfiguration(1);
  await device.claimInterface(0);
  const bytes = buildEscPosBinaryBuffer(data);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  await device.transferOut(1, copy.buffer);
  await device.close();
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator?.credentials?.create === 'function'
  );
}

export interface PasskeyEnrollmentResult {
  credentialId: string;
  rpId: string;
  transports: string[];
  createdAt: string;
}

/**
 * Registers a FIDO2 / WebAuthn passkey in the browser for quick kiosk/staff unlock (#42).
 */
export async function enrollBrowserPasskey(
  memberId: string,
  memberName: string,
  memberEmail: string
): Promise<PasskeyEnrollmentResult> {
  if (!isWebAuthnSupported()) {
    throw new Error('WebAuthn Passkeys require a secure HTTPS context with browser credential support.');
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new TextEncoder().encode(memberId.slice(0, 32));
  const rpId = window.location.hostname || 'localhost';

  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Nalanda Library', id: rpId },
      user: {
        id: userId,
        name: memberEmail,
        displayName: memberName,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
      timeout: 45_000,
    },
  })) as PublicKeyCredential | null;

  if (!cred) {
    throw new Error('Passkey registration was cancelled.');
  }

  return {
    credentialId: cred.id,
    rpId,
    transports: ['internal', 'hybrid'],
    createdAt: new Date().toISOString(),
  };
}
