import React, { createContext, useContext, useEffect, useState } from 'react';

export type UiLanguage = 'en' | 'hi' | 'mr' | 'bn' | 'ta' | 'te' | 'gu' | 'ml';

const UI_LANG_STORAGE_KEY = 'nalanda_ui_lang_v1';

export const UI_LANGUAGE_OPTIONS: Array<{ code: UiLanguage; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
];

const EN_DICTIONARY = {
  brandTitle: 'Nalanda Granthalaya',
  brandTagline: 'Open Community Library & Digital Reading Commons',
  navCatalog: 'Catalog',
  navPatron: 'My Library',
  navCommunity: 'Spaces & Clubs',
  navKiosk: 'Self-Kiosk',
  navAcademic: 'Academic Commons',
  navDesk: 'Librarian Desk',
  navAnalytics: 'Analytics',
  userLogin: 'User Login',
  userLoginRegister: 'User Login / Register',
  adminLogin: 'Admin Login',
  signOut: 'Sign Out',
  demoSandbox: 'Demo Sandbox',
  reconnectLive: 'Reconnect Live',
  offlineBanner: 'Offline mode detected: catalog stays browsable from cache.',
  switchToHindi: 'हिन्दी में देखें',
  switchToEnglish: 'Switch to English',
  darkMode: 'Dark Mode',
  lightMode: 'Light Mode',
  searchPlaceholder: 'Search by title, author, ISBN-13/10, topic, transliteration, or try natural language…',
  semanticModeLabel: 'Semantic AI Search',
  hybridRrfLabel: 'Hybrid RRF AI',
  frbrGroupLabel: 'Group Editions (FRBR)',
  askCollectionLabel: 'Ask Collection (KG)',
  semanticHint: 'Search by meaning or theme (BM25 + 384-dim pgvector RRF fusion)',
  paginationPrev: 'Previous',
  paginationNext: 'Next',
  paginationShowing: 'Showing',
  paginationOf: 'of',
  paginationTitles: 'titles',
  addNewBook: 'Add New Book',
  scanBarcode: 'Scan Barcode',
  resetFilters: 'Reset Filters',
  studySpacesHeading: 'Reading Rooms & Study Pods',
  bookClubsHeading: 'Book Clubs & Library Events',
  donationsHeading: 'Donate a Book to Library Commons',
  stocktakeHeading: 'Mobile Shelf Stocktake Audit',
  readerAndNotes: 'Open Digital Reader & Notes',
  shelfMapLabel: 'View Shelf Location Map',
  commandPaletteBtn: 'Quick Search',
  commandPaletteTitle: 'Quick Command Palette',
  commandPalettePlaceholder: 'Search books, jump to branch, or run an action…',
  commandPaletteEmpty: 'No matching books or actions found.',
  allBranches: 'All Branches',
  branchLabel: 'Branch',
  forgotPassword: 'Forgot Password?',
  sendResetLink: 'Send Reset Email',
  resetEmailSent: 'Password recovery email sent! Open the link in your inbox to choose a new password.',
  setNewPasswordHeading: 'Choose a New Password',
  newPasswordLabel: 'New Password (min 6 characters)',
  confirmPasswordLabel: 'Confirm New Password',
  updatePasswordBtn: 'Update Password',
  passwordUpdatedMsg: 'Your password has been updated. You are ready to continue.',
  backToSignIn: 'Back to Sign In',
  recommendedForYou: 'Recommended For You',
  printCertificate: 'Print Annual Certificate',
  certificateTitle: 'Annual Reading Achievement Certificate',
  upiReferenceLabel: 'UPI UTR Reference (e.g. 435198234120)',
  submitUpiBtn: 'Submit UPI Reference',
  upiSubmittedBadge: 'UTR Submitted for Verification',
  browserAlertsEnable: 'Enable Due-Date Browser Alerts',
  browserAlertsEnabled: 'Due-Date Browser Alerts Active',
  downloadIcs: 'Add to Calendar (.ics)',
  epubViewerBadge: 'Interactive EPUB eBook Reader',
  audiobookPlayerBadge: 'Streaming Audiobook Player',
  playbackSpeed: 'Speed',
  chapterPrev: 'Previous Chapter',
  chapterNext: 'Next Chapter',
  recurringWeeklyLabel: 'Repeat Weekly Reservation',
  recurringWeeksCount: 'Weeks',
  maintenanceStatus: 'Maintenance',
  batchBarcodeQueue: 'Batch Label Print Queue',
  addToPrintQueue: 'Queue Barcode',
  clearPrintQueue: 'Clear Queue',
  printSelectedLabels: 'Print Queued Labels',
  conditionClaimsTab: 'Condition & Claims',
  recordDamageClaim: 'Record Condition / Damage Claim',
  verifyUpiBtn: 'Verify & Mark Paid',
  maintenanceBlackoutHeading: 'Maintenance Blackout Slot',
  curatedExhibitsHeading: 'Curated Digital Exhibits',
  readingBingoHeading: 'Reading Challenges & Bingo',
  privacyModeLabel: 'Auto-Purge Loan History on Return',
  bionicReadingLabel: 'Bionic Reading',
  dyslexiaFontLabel: 'Dyslexia Font',
  ttsReadAloudLabel: 'Read Aloud (TTS)',
  cdlBorrowSeat: 'Borrow Digital CDL Seat (2h)',
  cdlReleaseSeat: 'Return Digital Seat Early',
  kioskHeading: 'Self-Checkout Touch Kiosk',
  academicCommonsHeading: 'Academic Commons, Course Reserves & Theses',
  acquisitionsHeading: 'Acquisitions & Serials',
  equipmentHeading: 'Library of Things (Equipment)',
  crewWeedingHeading: 'CREW / MUSTIE Weeding Advisor',
  opdsFeedLabel: 'OPDS 1.2 Feed',
  oaiPmhLabel: 'OAI-PMH 2.0 Harvest',
};

export type TranslationKey = keyof typeof EN_DICTIONARY;

const DICTIONARY: Record<UiLanguage, Partial<Record<TranslationKey, string>>> = {
  en: EN_DICTIONARY,
  hi: {
    brandTitle: 'नालंदा ग्रंथालय',
    brandTagline: 'सामुदायिक पुस्तकालय एवं डिजिटल पठन केंद्र',
    navCatalog: 'सूची (कैटलॉग)',
    navPatron: 'मेरी लाइब्रेरी',
    navCommunity: 'अध्ययन कक्ष व क्लब',
    navKiosk: 'स्व-चेकआउट कियोस्क',
    navAcademic: 'शैक्षणिक संसाधन',
    navDesk: 'पुस्तकालय डेस्क',
    navAnalytics: 'विश्लेषण',
    userLogin: 'पाठक लॉगिन',
    userLoginRegister: 'पाठक लॉगिन / पंजीकरण',
    adminLogin: 'प्रबंधक लॉगिन',
    signOut: 'लॉग आउट',
    demoSandbox: 'डेमो सैंडबॉक्स',
    reconnectLive: 'लाइव डेटाबेस जोड़ें',
    offlineBanner: 'ऑफ़लाइन मोड: कैश से कैटलॉग पढ़ा जा सकता है।',
    switchToHindi: 'हिन्दी में देखें',
    switchToEnglish: 'English में देखें',
    darkMode: 'डार्क मोड',
    lightMode: 'लाइट मोड',
    searchPlaceholder: 'शीर्षक, लेखक, ISBN, देवनागरी/रोमन या विषय के आधार पर खोजें…',
    semanticModeLabel: 'अर्थ-आधारित खोज (AI Semantic)',
    hybridRrfLabel: 'हाइब्रिड RRF AI खोज',
    frbrGroupLabel: 'संस्करण समूहन (FRBR)',
    askCollectionLabel: 'संग्रह से पूछें (KG)',
    semanticHint: 'विषय या विचार से पुस्तकें खोजें (BM25 + 384-dim pgvector)',
    paginationPrev: 'पिछला',
    paginationNext: 'अगला',
    paginationShowing: 'दिखा रहे हैं',
    paginationOf: 'कुल',
    paginationTitles: 'पुस्तकें',
    addNewBook: 'नई पुस्तक जोड़ें',
    scanBarcode: 'बारकोड स्कैन',
    resetFilters: 'फ़िल्टर रीसेट',
    studySpacesHeading: 'अध्ययन कक्ष एवं स्टडी पॉड बुकिंग',
    bookClubsHeading: 'पुस्तक क्लब एवं पुस्तकालय कार्यक्रम',
    donationsHeading: 'पुस्तकालय को पुस्तक दान करें',
    stocktakeHeading: 'शेल्फ स्टॉकटेक ऑडिट',
    readerAndNotes: 'ई-बुक रीडर व निजी नोट्स खोलें',
    shelfMapLabel: 'शेल्फ मानचित्र देखें',
    commandPaletteBtn: 'त्वरित खोज',
    commandPaletteTitle: 'त्वरित कमांड पैलेट',
    commandPalettePlaceholder: 'पुस्तक खोजें, शाखा चुनें, या कार्य चलाएँ…',
    commandPaletteEmpty: 'कोई मेल खाती पुस्तक या कार्य नहीं मिला।',
    allBranches: 'सभी शाखाएँ',
    branchLabel: 'शाखा',
    forgotPassword: 'पासवर्ड भूल गए?',
    sendResetLink: 'रीसेट लिंक भेजें',
    resetEmailSent: 'पासवर्ड रीसेट ईमेल भेज दिया गया है! नया पासवर्ड सेट करने के लिए इनबॉक्स देखें।',
    setNewPasswordHeading: 'नया पासवर्ड सेट करें',
    newPasswordLabel: 'नया पासवर्ड (कम से कम 6 अक्षर)',
    confirmPasswordLabel: 'नये पासवर्ड की पुष्टि करें',
    updatePasswordBtn: 'पासवर्ड अपडेट करें',
    passwordUpdatedMsg: 'आपका पासवर्ड सफलतापूर्वक बदल दिया गया है।',
    backToSignIn: 'लॉगिन पर वापस जाएँ',
    recommendedForYou: 'आपके लिए अनुशंसित पुस्तकें',
    printCertificate: 'वार्षिक पठन प्रमाणपत्र प्रिंट करें',
    certificateTitle: 'वार्षिक पठन उपलब्धि प्रमाणपत्र',
    upiReferenceLabel: 'UPI UTR संदर्भ संख्या (जैसे 435198234120)',
    submitUpiBtn: 'UPI संदर्भ जमा करें',
    upiSubmittedBadge: 'सत्यापन हेतु UTR जमा किया गया',
    browserAlertsEnable: 'देय तिथि ब्राउज़र अलर्ट चालू करें',
    browserAlertsEnabled: 'देय तिथि ब्राउज़र अलर्ट सक्रिय',
    downloadIcs: 'कैलेंडर में जोड़ें (.ics)',
    epubViewerBadge: 'इंटरैक्टिव EPUB ई-बुक रीडर',
    audiobookPlayerBadge: 'स्ट्रीमिंग ऑडियोबुक प्लेयर',
    playbackSpeed: 'गति',
    chapterPrev: 'पिछला अध्याय',
    chapterNext: 'अगला अध्याय',
    recurringWeeklyLabel: 'साप्ताहिक बुकिंग दोहराएँ',
    recurringWeeksCount: 'सप्ताह',
    maintenanceStatus: 'रखरखाव',
    batchBarcodeQueue: 'बैच बारकोड प्रिंट कतार',
    addToPrintQueue: 'प्रिंट कतार में जोड़ें',
    clearPrintQueue: 'कतार साफ़ करें',
    printSelectedLabels: 'चयनित लेबल प्रिंट करें',
    conditionClaimsTab: 'पुस्तक स्थिति व क्षति दावे',
    recordDamageClaim: 'पुस्तक स्थिति / क्षति दावा दर्ज करें',
    verifyUpiBtn: 'सत्यापित करें व भुगतान दर्ज करें',
    maintenanceBlackoutHeading: 'कक्ष रखरखाव ब्लैकआउट स्लॉट',
    curatedExhibitsHeading: 'चयनित डिजिटल प्रदर्शनी',
    readingBingoHeading: 'पठन चुनौतियाँ व बिंगो',
    privacyModeLabel: 'वापसी पर ऋण इतिहास स्वतः मिटाएँ',
    bionicReadingLabel: 'बायोनिक पठन',
    dyslexiaFontLabel: 'डिस्लेक्सिया फ़ॉन्ट',
    ttsReadAloudLabel: 'सुनें (बोलकर पठन)',
    cdlBorrowSeat: 'डिजिटल सीट उधार लें (2 घंटे)',
    cdlReleaseSeat: 'डिजिटल सीट शीघ्र लौटाएँ',
    kioskHeading: 'स्व-सेवा टच चेकआउट कियोस्क',
    academicCommonsHeading: 'पाठ्यक्रम आरक्षित पुस्तकें एवं शोध भंडार',
    acquisitionsHeading: 'क्रय, विक्रेता व पत्रिका प्रबंधन',
    equipmentHeading: 'उपकरण एवं लैपटॉप ऋण (Library of Things)',
    crewWeedingHeading: 'संग्रह छँटाई (CREW / MUSTIE) सलाहकार',
  },
  mr: {
    brandTitle: 'नालंदा ग्रंथालय',
    brandTagline: 'सामुदायिक ग्रंथालय व डिजिटल वाचन कक्ष',
    navCatalog: 'ग्रंथसूची',
    navPatron: 'माझे ग्रंथालय',
    navCommunity: 'अभ्यास कक्ष व मंडळे',
    navKiosk: 'स्व-तपासणी कियोस्क',
    navAcademic: 'शैक्षणिक संग्रह',
    navDesk: 'ग्रंथपाल कक्ष',
    navAnalytics: 'विश्लेषण',
    searchPlaceholder: 'पुस्तक, लेखक, ISBN किंवा विषय शोधा…',
    recommendedForYou: 'तुमच्यासाठी शिफारस केलेली पुस्तके',
  },
  bn: {
    brandTitle: 'নালন্দা গ্রন্থাগার',
    brandTagline: 'উন্মুক্ত কমিউনিটি লাইব্রেরি ও ডিজিটাল পাঠকেন্দ্র',
    navCatalog: 'ক্যাটালগ',
    navPatron: 'আমার লাইব্রেরি',
    navCommunity: 'পাঠকক্ষ ও ক্লাব',
    navKiosk: 'সেল্ফ-কিয়স্ক',
    navAcademic: 'অ্যাকাডেমিক ভান্ডার',
    navDesk: 'গ্রন্থাগারিক ডেস্ক',
    navAnalytics: 'বিশ্লেষণ',
    searchPlaceholder: 'বই, লেখক, ISBN বা বিষয় অনুসন্ধান করুন…',
    recommendedForYou: 'আপনার জন্য প্রস্তাবিত বই',
  },
  ta: {
    brandTitle: 'நாளந்தா நூலகம்',
    brandTagline: 'பொது நூலகம் மற்றும் டிஜிட்டல் வாசிப்பு மையம்',
    navCatalog: 'நூல் பட்டியல்',
    navPatron: 'என் நூலகம்',
    navCommunity: 'படிப்பறைகள் & மன்றங்கள்',
    navKiosk: 'சுய-சேவை மையம்',
    navAcademic: 'ஆய்வு மற்றும் பாடநூல்',
    navDesk: 'நூலகர் மேசை',
    navAnalytics: 'பகுப்பாய்வு',
    searchPlaceholder: 'தலைப்பு, ஆசிரியர், ISBN அல்லது தலைப்பு மூலம் தேடுங்கள்…',
    recommendedForYou: 'உங்களுக்கான பரிந்துரைகள்',
  },
  te: {
    brandTitle: 'నలంద గ్రంథాలయం',
    brandTagline: 'ప్రజా గ్రంథాలయం & డిజిటల్ పఠన కేంద్రం',
    navCatalog: 'పుస్తక జాబితా',
    navPatron: 'నా గ్రంథాలయం',
    navCommunity: 'అధ్యయన గదులు',
    navKiosk: 'స్వీయ-సేవా కియోస్క్',
    navAcademic: 'విద్యా పరిశోధన',
    navDesk: 'గ్రంథపాలకుని డెస్క్',
    navAnalytics: 'విశ్లేషణ',
    searchPlaceholder: 'పుస్తకం, రచయిత లేదా ISBN ద్వారా శోధించండి…',
    recommendedForYou: 'మీ కోసం సిఫార్సులు',
  },
  gu: {
    brandTitle: 'નાલંદા ગ્રંથાલય',
    brandTagline: 'સાર્વજનિક પુસ્તકાલય અને ડિજિટલ વાંચન કેન્દ્ર',
    navCatalog: 'પુસ્તક સૂચિ',
    navPatron: 'મારું પુસ્તકાલય',
    navCommunity: 'અભ્યાસ કક્ષ અને ક્લબ',
    navKiosk: 'સ્વ-સેવા કિઓસ્ક',
    navAcademic: 'શૈક્ષણિક ભંડાર',
    navDesk: 'ગ્રંથપાલ ડેસ્ક',
    navAnalytics: 'વિશ્લેષણ',
    searchPlaceholder: 'પુસ્તક, લેખક અથવા ISBN દ્વારા શોધો…',
    recommendedForYou: 'તમારા માટે ભલામણો',
  },
  ml: {
    brandTitle: 'നളന്ദ ഗ്രന്ഥാലയം',
    brandTagline: 'പൊതു ലൈബ്രറിയും ഡിജിറ്റൽ വായനശാലയും',
    navCatalog: 'പുസ്തകപ്പട്ടിക',
    navPatron: 'എന്റെ ലൈബ്രറി',
    navCommunity: 'വായനാമുറികൾ',
    navKiosk: 'സെൽഫ്-കിയോസ്ക്',
    navAcademic: 'അക്കാദമിക് ശേഖരം',
    navDesk: 'ലൈബ്രേറിയൻ ഡെസ്ക്',
    navAnalytics: 'വിശകലനം',
    searchPlaceholder: 'പുസ്തകം, രചയിതാവ് അല്ലെങ്കിൽ ISBN തിരയുക…',
    recommendedForYou: 'നിങ്ങൾക്കുള്ള ശുപാർശകൾ',
  },
};

interface I18nContextValue {
  lang: UiLanguage;
  setLang: (next: UiLanguage) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
  l: (en: string, hi: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => undefined,
  toggleLang: () => undefined,
  t: (key) => EN_DICTIONARY[key],
  l: (en) => en,
});

export function getTranslation(lang: UiLanguage, key: TranslationKey): string {
  return DICTIONARY[lang]?.[key] ?? DICTIONARY.hi?.[key] ?? EN_DICTIONARY[key];
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(UI_LANG_STORAGE_KEY);
      if (
        saved === 'hi' ||
        saved === 'mr' ||
        saved === 'bn' ||
        saved === 'ta' ||
        saved === 'te' ||
        saved === 'gu' ||
        saved === 'ml'
      ) {
        return saved;
      }
      return 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(UI_LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage access issues
    }
  }, [lang]);

  const setLang = (next: UiLanguage) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));
  const t = (key: TranslationKey) => DICTIONARY[lang]?.[key] ?? EN_DICTIONARY[key];
  const l = (en: string, hi: string) => (lang === 'en' ? en : hi);

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, toggleLang, t, l } },
    children
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
