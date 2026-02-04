
import React from 'react';
import { Language, Category } from './types';

export const LANGUAGES = [
  { code: Language.ENGLISH, label: 'English', native: 'English' },
  { code: Language.MARATHI, label: 'Marathi', native: 'मराठी' },
  { code: Language.HINDI, label: 'Hindi', native: 'हिन्दी' },
];

export const CATEGORIES = [
  { id: Category.FARMER, label: { en: 'Farmer', mr: 'शेतकरी', hi: 'किसान' }, icon: '🚜' },
  { id: Category.STUDENT, label: { en: 'Student', mr: 'विद्यार्थी', hi: 'छात्र' }, icon: '🎓' },
  { id: Category.WOMEN, label: { en: 'Women', mr: 'महिला', hi: 'महिला' }, icon: '👩' },
  { id: Category.UNEMPLOYED, label: { en: 'Unemployed', mr: 'बेरोजगार', hi: 'बेरोजगार' }, icon: '💼' },
  { id: Category.EMPLOYED, label: { en: 'Employed', mr: 'नोकरी करणारा', hi: 'रोजगार' }, icon: '👨‍💼' },
  { id: Category.DISABLED, label: { en: 'Divyang', mr: 'दिव्यांग', hi: 'दिव्यांग' }, icon: '♿' },
  { id: Category.SENIOR_CITIZEN, label: { en: 'Senior Citizen', mr: 'ज्येष्ठ नागरिक', hi: 'वरिष्ठ नागरिक' }, icon: '👴' },
];

export const UI_STRINGS = {
  welcome: {
    en: 'Welcome to Maharashtra Govt Scheme Assistant',
    mr: 'महाराष्ट्र शासकीय योजना सहाय्यकामध्ये आपले स्वागत आहे',
    hi: 'महाराष्ट्र सरकारी योजना सहायक में आपका स्वागत है'
  },
  selectLang: {
    en: 'Choose your language',
    mr: 'तुमची भाषा निवडा',
    hi: 'अपनी भाषा चुनें'
  },
  selectCat: {
    en: 'Who are you?',
    mr: 'तुम्ही कोण आहात?',
    hi: 'आप कौन हैं?'
  },
  inputPlaceholder: {
    en: 'Type your message...',
    mr: 'तुमचा संदेश टाइप करा...',
    hi: 'अपना संदेश टाइप करें...'
  },
  back: {
    en: 'Back',
    mr: 'मागे',
    hi: 'पीछे'
  }
};
