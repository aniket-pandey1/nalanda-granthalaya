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
    semanticHint: 'Search by meaning or theme (pgvector + concept index)',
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
    semanticModeLabel: 'अर्थ-आधारित खोज (Semantic)',
    semanticHint: 'विषय या विचार से पुस्तकें खोजें (pgvector)',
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
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface I18nContextValue {
  lang: UiLanguage;
  setLang: (next: UiLanguage) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => undefined,
  toggleLang: () => undefined,
  t: (key) => DICTIONARY.en[key],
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

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, toggleLang, t } },
    children
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
