const ARABIC_ZERO = 0x0660; // '٠' (Arabic keyboards)
const PERSIAN_ZERO = 0x06f0; // '۰' (some Android keyboards)

// 01 + network (0 Vodafone, 1 Etisalat, 2 Orange, 5 WE) + 8 digits
const EGYPTIAN_MOBILE = /^01[0125]\d{8}$/;

export function normalizePhone(input: string): string | null {
  // 1. Arabic / Persian digits → English digits.
  //    Digits are consecutive in Unicode, so '٣' - '٠' = 3.
  const englishDigits = input.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = code >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_ZERO;
    return String(code - zero);
  });

  // 2. Keep digits only: drops spaces, dashes, '+' and anything else.
  const digits = englishDigits.replace(/\D/g, '');

  // 3. Drop the country code: 0020… and 20… become 0…
  let local = digits;

  if (local.startsWith('0020')) {
    local = '0' + local.slice(4);
  } else if (local.startsWith('20')) {
    local = '0' + local.slice(2);
  }

  // 4. Must be exactly a valid Egyptian mobile number.
  return EGYPTIAN_MOBILE.test(local) ? local : null;
}
