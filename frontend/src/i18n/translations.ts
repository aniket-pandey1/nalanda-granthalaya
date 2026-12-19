import React, { createContext, useContext, useEffect, useState } from 'react';

export type UiLanguage = 'en' | 'hi';

const UI_LANG_STORAGE_KEY = 'nalanda_ui_lang_v1';

const DICTIONARY = {
  en: {
    brandTitle: 'Nalanda Granthalaya',
    brandTagline: 'Open Community Library & Digital Reading Commons',
    navCatalog: 'Catalog',
    navPatron: 'My Library',
    navCommunity: 'Spaces & Clubs',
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
    searchPlaceholder: 'Search by title, author, ISBN-13/10, topic, or try natural language…',
    semanticModeLabel: 'Semantic AI Search',
    semanticHint: 'Search by meaning or theme (384-dim pgvector + concept index)',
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
  },
  hi: {
    brandTitle: 'नालंदा ग्रंथालय',
    brandTagline: 'सामुदायिक पुस्तकालय एवं डिजिटल पठन केंद्र',
    navCatalog: 'सूची (कैटलॉग)',
    navPatron: 'मेरी लाइब्रेरी',
    navCommunity: 'अध्ययन कक्ष व क्लब',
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
    searchPlaceholder: 'शीर्षक, लेखक, ISBN, या भाव के आधार पर पुस्तक खोजें…',
    semanticModeLabel: 'अर्थ-आधारित खोज (AI Semantic)',
    semanticHint: 'विषय या विचार से पुस्तकें खोजें (384-dim pgvector)',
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
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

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
  t: (key) => DICTIONARY.en[key],
  l: (en) => en,
});

export function getTranslation(lang: UiLanguage, key: TranslationKey): string {
  return DICTIONARY[lang][key] ?? DICTIONARY.en[key];
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(UI_LANG_STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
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
  const t = (key: TranslationKey) => getTranslation(lang, key);
  const l = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, toggleLang, t, l } },
    children
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
