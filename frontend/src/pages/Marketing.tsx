import { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  MessageSquare,
  Search,
  Plus,
  Edit2,
  Trash2,
  Send,
  CheckCircle2,
  Phone,
  Mail,
  Award,
  Sparkles,
  ChevronRight,
  Copy,
  Building2,
  Smartphone,
  Globe,
  FileText,
  Image as ImageIcon,
  Check,
  CheckCheck,
  Clock,
  ArrowRight,
  Tag,
  SlidersHorizontal,
  Layers,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
  Zap,
  Settings2,
  Megaphone,
  Play,
  Pause,
  Calendar,
  Activity,
} from 'lucide-react'
import { toast } from 'sonner'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  marketingApi,
  type CommunicationTemplate,
} from '@/api/marketingApi'
import { campaignApi } from '@/api/campaignApi'
import { useBranchContext } from '@/store/BranchContext'

const cardStyle: React.CSSProperties = {
  background: 'var(--color-card)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  padding: 18,
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  minHeight: 38,
  border: '1px solid var(--color-border)',
  borderRadius: 6,
  padding: '8px 10px',
  background: 'var(--color-background)',
  color: 'var(--color-foreground)',
  font: 'inherit',
  fontSize: 13,
}

// ─── Automated Customer Journey Triggers Data Models ───────────────────────────

export interface CustomerJourneyTrigger {
  id: string
  name: string
  description: string
  audienceFilter: string
  category: string
  defaultChannel: 'WHATSAPP' | 'SMS' | 'EMAIL'
  enabled: boolean
  scheduleTime: string
  linkedTemplateId?: string
  voucherDiscount?: string
  voucherCode?: string
  accentColor: string
  totalSent?: number
  nextRun?: string
}

export const INITIAL_JOURNEY_TRIGGERS: CustomerJourneyTrigger[] = [
  {
    id: 'trig_birthday',
    name: 'Birthday Greetings',
    description: 'Auto-dispatches at 9:00 AM on customer birthday with ₹1,000 gift voucher.',
    audienceFilter: 'BIRTHDAY_TODAY',
    category: 'BIRTHDAY',
    defaultChannel: 'WHATSAPP',
    enabled: true,
    scheduleTime: '09:00 AM Daily',
    linkedTemplateId: 'tpl_wa_birthday',
    voucherDiscount: '₹1,000 OFF',
    voucherCode: 'BDAY1000',
    accentColor: '#EC4899',
    totalSent: 342,
    nextRun: 'Tomorrow at 09:00 AM',
  },
  {
    id: 'trig_anniversary',
    name: 'Anniversary Wishes',
    description: 'Wedding anniversary greetings with personalized couple bands catalog link.',
    audienceFilter: 'ANNIVERSARY_TODAY',
    category: 'ANNIVERSARY',
    defaultChannel: 'WHATSAPP',
    enabled: true,
    scheduleTime: '09:30 AM Daily',
    linkedTemplateId: 'tpl_wa_anniv',
    voucherDiscount: '25% OFF Making Charges',
    voucherCode: 'ANNIV25',
    accentColor: '#8B5CF6',
    totalSent: 288,
    nextRun: 'Tomorrow at 09:30 AM',
  },
  {
    id: 'trig_invoice',
    name: 'Invoice Receipt & Points',
    description: 'Instant WhatsApp digital receipt & loyalty points confirmation on POS billing.',
    audienceFilter: 'INVOICE_RECENT',
    category: 'INVOICE',
    defaultChannel: 'WHATSAPP',
    enabled: true,
    scheduleTime: 'Real-time on POS Billing',
    linkedTemplateId: 'tpl_wa_receipt',
    voucherDiscount: 'Earn 1 Pt per ₹100',
    voucherCode: 'TAX-INVOICE',
    accentColor: '#10B981',
    totalSent: 1205,
    nextRun: 'Event Hook Active (Listening to POS)',
  },
  {
    id: 'trig_payment_due',
    name: 'Payment Due Reminder',
    description: 'Friendly payment balance reminders sent 2 days prior to invoice due date.',
    audienceFilter: 'PAYMENT_DUE',
    category: 'PAYMENT_REMINDER',
    defaultChannel: 'SMS',
    enabled: true,
    scheduleTime: '10:00 AM (2 Days Prior)',
    linkedTemplateId: 'tpl_sms_payment',
    voucherDiscount: 'Zero Late Interest',
    voucherCode: 'PAY-NOW',
    accentColor: '#F59E0B',
    totalSent: 418,
    nextRun: 'Tomorrow at 10:00 AM',
  },
  {
    id: 'trig_gold_rates',
    name: 'Daily Bullion Rate Bulletin',
    description: 'Daily morning broadcast of official 24K pure gold, 22K hallmark, and fine silver rates.',
    audienceFilter: 'ALL',
    category: 'GENERAL',
    defaultChannel: 'WHATSAPP',
    enabled: true,
    scheduleTime: '10:30 AM (Market Open)',
    linkedTemplateId: 'tpl_wa_bullion',
    voucherDiscount: 'Live MCX Indexed Rates',
    voucherCode: 'BULLION-TODAY',
    accentColor: '#EAB308',
    totalSent: 2840,
    nextRun: 'Tomorrow at 10:30 AM',
  },
  {
    id: 'trig_order_pickup',
    name: 'Custom Order Ready For Pickup',
    description: 'Automated SMS & WhatsApp alert dispatched when workshop marks bespoke item ready.',
    audienceFilter: 'ALL',
    category: 'ORDERS',
    defaultChannel: 'SMS',
    enabled: true,
    scheduleTime: 'Real-time on Order Completion',
    linkedTemplateId: 'tpl_sms_order',
    voucherDiscount: 'Quality Certificate Ready',
    voucherCode: 'READY-PICKUP',
    accentColor: '#3B82F6',
    totalSent: 195,
    nextRun: 'Event Hook Active (Listening to QC)',
  },
]

// ─── Preset Templates & Jewelry Variables ──────────────────────────────────────

interface TemplatePreset {
  id: string
  name: string
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL'
  category: 'FESTIVAL' | 'BIRTHDAY' | 'ANNIVERSARY' | 'INVOICE' | 'PAYMENT_REMINDER' | 'LOYALTY' | 'GENERAL'
  festivalName?: string
  subject?: string
  dltTemplateId?: string
  headerType: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT'
  headerText?: string
  body: string
  footer?: string
  btn1Type?: 'NONE' | 'URL' | 'PHONE' | 'QUICK_REPLY'
  btn1Label?: string
  btn1Value?: string
  btn2Type?: 'NONE' | 'URL' | 'PHONE' | 'QUICK_REPLY'
  btn2Label?: string
  btn2Value?: string
}

const TEMPLATE_PRESETS: TemplatePreset[] = [
  // ─── WhatsApp Presets ───
  {
    id: 'diwali_festive',
    name: 'Diwali & Dhanteras Festive Dhamaka',
    channel: 'WHATSAPP',
    category: 'FESTIVAL',
    festivalName: 'DIWALI',
    headerType: 'TEXT',
    headerText: '🪔 Shubh Deepavali Exclusive Offer',
    body: 'Dear {customer_name},\n\nMay the divine light of Diwali illuminate your life with infinite joy, good health, and immense prosperity! ✨\n\nCelebrate Dhanteras & Diwali with hallmark jewellery at {store_name}:\n🪙 Today 22K Gold Rate: ₹{gold_rate_22k}/g\n🎁 Flat {voucher_discount} OFF on Making Charges\n🎟️ Use Festive Voucher: {voucher_code}\n\nVisit our {branch_name} showroom or call us at {store_phone}. Valid till {offer_validity}.',
    footer: 'JewelOS Certified Pure Gold (BIS 916)',
    btn1Type: 'URL',
    btn1Label: 'View Festive Catalog',
    btn1Value: 'https://jewelos.in/festive-collection',
    btn2Type: 'PHONE',
    btn2Label: 'Call Showroom',
    btn2Value: '+919999999999',
  },
  {
    id: 'akshaya_tritiya',
    name: 'Akshaya Tritiya Auspicious Gold Booking',
    channel: 'WHATSAPP',
    category: 'FESTIVAL',
    festivalName: 'AKSHAYA_TRITIYA',
    headerType: 'TEXT',
    headerText: '🌟 Akshaya Tritiya Gold Booking Open',
    body: 'Dear {customer_name},\n\nInvoke eternal wealth and prosperity this Akshaya Tritiya! 🌟\n\nLock in your bullion and jewellery at today\'s guaranteed rates:\n💎 24K Pure Bullion: ₹{gold_rate_24k}/g\n👑 22K Hallmark Gold: ₹{gold_rate_22k}/g\n🎁 Complimentary Silver Coin on bookings above ₹50,000!\n\nUse your exclusive VIP voucher {voucher_code} at {store_name}, {branch_name}.',
    footer: 'Terms & conditions apply • BIS Hallmarked',
    btn1Type: 'URL',
    btn1Label: 'Pre-Book Gold Now',
    btn1Value: 'https://jewelos.in/book-gold',
    btn2Type: 'PHONE',
    btn2Label: 'Talk to Assayer',
    btn2Value: '+919999999999',
  },
  {
    id: 'birthday_greeting',
    name: 'Birthday Greeting with VIP Gift Discount',
    channel: 'WHATSAPP',
    category: 'BIRTHDAY',
    headerType: 'TEXT',
    headerText: '🎂 Happy Birthday from JewelOS!',
    body: 'Warmest birthday wishes to you, dear {customer_name}! 🎉🎈\n\nOn your special day, {store_name} has a sparkling gift exclusively for you:\n🎁 Exclusive Gift: Flat {voucher_discount} OFF on Diamond & Gold Jewellery!\n🌟 Plus: {points} bonus loyalty points credited to your VIP account!\n\nRedeem with your birthday voucher {voucher_code} at {branch_name}. Valid till {due_date}. Wishing you a fabulous year ahead!',
    footer: 'Exclusive for {tier_name} Members',
    btn1Type: 'URL',
    btn1Label: 'Claim Birthday Gift',
    btn1Value: 'https://jewelos.in/vip-gift',
    btn2Type: 'PHONE',
    btn2Label: 'Reserve Showroom Visit',
    btn2Value: '+919999999999',
  },
  {
    id: 'anniversary_wish',
    name: 'Wedding Anniversary Wishes & Milestone Discount',
    channel: 'WHATSAPP',
    category: 'ANNIVERSARY',
    headerType: 'TEXT',
    headerText: '💍 Happy Wedding Anniversary!',
    body: 'Heartiest congratulations on your wedding anniversary, dear {customer_name}! ❤️\n\nMay your loving bond sparkle as brightly and eternally as diamond! ✨\n\nCelebrate your special milestone with {store_name}:\n💎 Special {voucher_discount} OFF on Anniversary Couple Bands & Solitaires\n🎟️ Use code {voucher_code} before {due_date}.\n\nVisit our {branch_name} showroom and celebrate eternal romance!',
    footer: 'JewelOS Fine Jewellery',
    btn1Type: 'URL',
    btn1Label: 'Browse Couple Bands',
    btn1Value: 'https://jewelos.in/anniversary',
    btn2Type: 'PHONE',
    btn2Label: 'Call Showroom',
    btn2Value: '+919999999999',
  },
  {
    id: 'daily_gold_rates',
    name: 'Daily Live Gold & Silver Rates Bulletin',
    channel: 'WHATSAPP',
    category: 'GENERAL',
    headerType: 'TEXT',
    headerText: '🏆 Daily Live Bullion & Jewellery Rates',
    body: 'Good Morning, {customer_name}!\n\nHere are today\'s official live market rates from {store_name} ({branch_name}):\n🥇 24K Pure Gold: ₹{gold_rate_24k}/gram\n👑 22K Hallmark (916): ₹{gold_rate_22k}/gram\n🥈 Pure Fine Silver: ₹{silver_rate}/gram\n\nPlanning your next jewellery purchase or old gold exchange? Get maximum purity value today. Contact us at {store_phone}.',
    footer: 'Rates updated live • BIS 916 Guaranteed',
    btn1Type: 'PHONE',
    btn1Label: 'Call For Rate Lock',
    btn1Value: '+919999999999',
    btn2Type: 'URL',
    btn2Label: 'Exchange Old Gold',
    btn2Value: 'https://jewelos.in/gold-rate',
  },
  {
    id: 'pos_invoice_points',
    name: 'POS Invoice & Digital Bill with Loyalty Points',
    channel: 'WHATSAPP',
    category: 'INVOICE',
    headerType: 'TEXT',
    headerText: '🧾 Invoice & Rewards Confirmation',
    body: 'Thank you for shopping at {store_name}, {customer_name}!\n\nYour purchase details:\n📄 Invoice Number: #{invoice_no}\n💰 Invoice Amount: ₹{invoice_amount}\n💳 Paid Via: {payment_mode}\n🎉 Reward Points Earned: +{points_earned} pts\n⭐ Total Points Balance: {points} pts (Value: ₹{points})\n\nView or download your digital tax invoice with HUID certificates below:',
    footer: 'Thank you for your patronage',
    btn1Type: 'URL',
    btn1Label: 'Download Digital Invoice',
    btn1Value: 'https://jewelos.in/invoice/view',
    btn2Type: 'URL',
    btn2Label: 'View Loyalty Balance',
    btn2Value: 'https://jewelos.in/loyalty-balance',
  },

  // ─── SMS (DLT) Presets ───
  {
    id: 'order_ready_pickup',
    name: 'Custom Order Ready for Showroom Pickup',
    channel: 'SMS',
    category: 'GENERAL',
    dltTemplateId: '1407161298456001',
    headerType: 'NONE',
    body: 'Dear {customer_name}, your custom jewellery order #{order_no} ({item_name}) is ready for pickup at {store_name}, {branch_name}. Please visit with your receipt. Team JewelOS',
  },
  {
    id: 'swarna_nidhi_chit',
    name: 'Monthly Gold Savings Scheme Due Alert',
    channel: 'SMS',
    category: 'PAYMENT_REMINDER',
    dltTemplateId: '1407161298456002',
    headerType: 'NONE',
    body: 'Dear {customer_name}, your gold savings scheme installment of Rs.{installment_amount} for {scheme_name} is due on {due_date}. Pay on time to secure 100% making charge bonus. {store_name}',
  },
  {
    id: 'payment_balance_due',
    name: 'Payment & Outstanding Balance Due Reminder',
    channel: 'SMS',
    category: 'PAYMENT_REMINDER',
    dltTemplateId: '1407161298456003',
    headerType: 'NONE',
    body: 'Dear {customer_name}, a friendly reminder that balance payment of Rs.{balance_due} for invoice #{invoice_no} is due by {due_date}. Please settle via UPI or visit {branch_name}. {store_name}',
  },
  {
    id: 'loyalty_tier_upgrade_sms',
    name: 'Loyalty VIP Tier Upgrade Alert',
    channel: 'SMS',
    category: 'LOYALTY',
    dltTemplateId: '1407161298456004',
    headerType: 'NONE',
    body: 'Congratulations {customer_name}! You have been upgraded to {tier_name} VIP Tier at {store_name}. Enjoy 2x reward points and exclusive festive preview access. Total balance: {points} pts.',
  },
  {
    id: 'akshaya_gold_booking_sms',
    name: 'Akshaya Tritiya Gold Booking SMS',
    channel: 'SMS',
    category: 'FESTIVAL',
    festivalName: 'AKSHAYA_TRITIYA',
    dltTemplateId: '1407161298456005',
    headerType: 'NONE',
    body: 'Shubh Akshaya Tritiya! Book 22K Hallmark Gold at guaranteed rate of Rs.{gold_rate_22k}/g today. Flat 25% off making charges with code {voucher_code}. Call {store_phone}. {store_name}',
  },

  // ─── Email Presets ───
  {
    id: 'bridal_vip_preview',
    name: 'Bridal & Heritage Collection VIP Preview',
    channel: 'EMAIL',
    category: 'FESTIVAL',
    festivalName: 'WEDDING_SEASON',
    subject: '👑 Exclusive VIP Invitation: Handcrafted Heritage & Bridal Preview',
    headerType: 'TEXT',
    headerText: '👑 Exclusive Bridal Collection VIP Preview',
    body: 'Dear {customer_name},\n\nStep into a world of royal opulence! 👑\n\nYou are cordially invited to an exclusive VIP preview of our latest Handcrafted Heritage & Polki Bridal Collection at {store_name}, {branch_name}.\n\n✨ Personal bridal styling consultation with our master jewellery designers\n✨ Special wedding order savings with voucher {voucher_code}\n✨ Valid till {offer_validity}\n\nBook your private showroom appointment today!',
    footer: 'By VIP Invitation Only',
    btn1Type: 'PHONE',
    btn1Label: 'Book Bridal Appointment',
    btn1Value: '+919999999999',
    btn2Type: 'URL',
    btn2Label: 'View Lookbook',
    btn2Value: 'https://jewelos.in/bridal-collection',
  },
  {
    id: 'festive_gold_offer_email',
    name: 'Festive Gold & Solitaire Exclusive Brochure',
    channel: 'EMAIL',
    category: 'FESTIVAL',
    festivalName: 'DIWALI',
    subject: '✨ Sparkling Festive Offers: BIS 916 Hallmark Gold & Certified Solitaires',
    headerType: 'TEXT',
    headerText: '✨ Sparkling Festive Offers',
    body: 'Dear {customer_name},\n\nCelebrate this festive season with pure elegance from {store_name}.\n\nWe are delighted to present our new Festive Catalogue featuring IGI Certified Solitaires and BIS 916 Hallmark Temple Jewellery.\n\n🎁 Exclusive Festive Privileges:\n• Zero Making Charges on select diamond necklaces\n• Flat ₹{voucher_discount} off using voucher code: {voucher_code}\n• Special Gold Bullion rates locked for advance bookings\n\nVisit our {branch_name} showroom today.',
    footer: 'JewelOS Certified Pure Gold (BIS 916)',
    btn1Type: 'URL',
    btn1Label: 'Browse Festive Catalog',
    btn1Value: 'https://jewelos.in/festive-collection',
  },
  {
    id: 'annual_rewards_email',
    name: 'Annual JewelRewards Statement & Special Gift',
    channel: 'EMAIL',
    category: 'LOYALTY',
    subject: '🎁 Your Annual JewelRewards Statement & Exclusive VIP Gift Voucher',
    headerType: 'TEXT',
    headerText: '🎁 Your Annual JewelRewards Statement',
    body: 'Dear {customer_name},\n\nThank you for being one of our most valued {tier_name} VIP patrons at {store_name}!\n\nHere is your annual rewards summary:\n⭐ Total Loyalty Points: {points} Points (Equivalent to ₹{points})\n📅 Expiry Date: {points_expiry_date}\n🎟️ Exclusive VIP Voucher: {voucher_code} (Flat {voucher_discount})\n\nRedeem your rewards on your next visit to {branch_name}.',
    footer: 'Exclusive for VIP Club Members',
    btn1Type: 'URL',
    btn1Label: 'Check VIP Rewards Online',
    btn1Value: 'https://jewelos.in/vip-rewards',
  },
]

// Master pre-created templates displayed out-of-the-box
export const CANONICAL_PRE_CREATED_TEMPLATES: CommunicationTemplate[] = [
  // 1. WhatsApp - Festival
  {
    id: 'tpl_wa_diwali',
    companyId: '',
    branchId: null,
    name: 'Diwali & Dhanteras Festive Dhamaka',
    channel: 'WHATSAPP',
    category: 'FESTIVAL',
    festivalName: 'DIWALI',
    subject: null,
    body: 'Dear {customer_name},\n\nMay the divine light of Diwali illuminate your life with infinite joy, good health, and immense prosperity! ✨\n\nCelebrate Dhanteras & Diwali with hallmark jewellery at {store_name}:\n🪙 Today 22K Gold Rate: ₹{gold_rate_22k}/g\n🎁 Flat {voucher_discount} OFF on Making Charges\n🎟️ Use Festive Voucher: {voucher_code}\n\nVisit our {branch_name} showroom or call us at {store_phone}. Valid till {offer_validity}.',
    variables: ['customer_name', 'store_name', 'gold_rate_22k', 'voucher_discount', 'voucher_code', 'branch_name', 'store_phone', 'offer_validity'],
    dltTemplateId: null,
    whatsappTemplateName: 'diwali_festive_offer_v1',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 2. WhatsApp - Festival
  {
    id: 'tpl_wa_akshaya',
    companyId: '',
    branchId: null,
    name: 'Akshaya Tritiya Auspicious Gold Booking',
    channel: 'WHATSAPP',
    category: 'FESTIVAL',
    festivalName: 'AKSHAYA_TRITIYA',
    subject: null,
    body: 'Dear {customer_name},\n\nInvoke eternal wealth and prosperity this Akshaya Tritiya! 🌟\n\nLock in your bullion and jewellery at today\'s guaranteed rates:\n💎 24K Pure Bullion: ₹{gold_rate_24k}/g\n👑 22K Hallmark Gold: ₹{gold_rate_22k}/g\n🎁 Complimentary Silver Coin on bookings above ₹50,000!\n\nUse your exclusive VIP voucher {voucher_code} at {store_name}, {branch_name}.',
    variables: ['customer_name', 'gold_rate_24k', 'gold_rate_22k', 'voucher_code', 'store_name', 'branch_name'],
    dltTemplateId: null,
    whatsappTemplateName: 'akshaya_gold_booking_v1',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 3. WhatsApp - Birthday
  {
    id: 'tpl_wa_birthday',
    companyId: '',
    branchId: null,
    name: 'Birthday Greeting with VIP Gift Discount',
    channel: 'WHATSAPP',
    category: 'BIRTHDAY',
    festivalName: null,
    subject: null,
    body: 'Warmest birthday wishes to you, dear {customer_name}! 🎉🎈\n\nOn your special day, {store_name} has a sparkling gift exclusively for you:\n🎁 Exclusive Gift: Flat {voucher_discount} OFF on Diamond & Gold Jewellery!\n🌟 Plus: {points} bonus loyalty points credited to your VIP account!\n\nRedeem with your birthday voucher {voucher_code} at {branch_name}. Valid till {due_date}. Wishing you a fabulous year ahead!',
    variables: ['customer_name', 'store_name', 'voucher_discount', 'points', 'voucher_code', 'branch_name', 'due_date'],
    dltTemplateId: null,
    whatsappTemplateName: 'customer_birthday_wish_v2',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 4. WhatsApp - Anniversary
  {
    id: 'tpl_wa_anniversary',
    companyId: '',
    branchId: null,
    name: 'Wedding Anniversary Wishes & Milestone Discount',
    channel: 'WHATSAPP',
    category: 'ANNIVERSARY',
    festivalName: null,
    subject: null,
    body: 'Heartiest congratulations on your wedding anniversary, dear {customer_name}! ❤️\n\nMay your loving bond sparkle as brightly and eternally as diamond! ✨\n\nCelebrate your special milestone with {store_name}:\n💎 Special {voucher_discount} OFF on Anniversary Couple Bands & Solitaires\n🎟️ Use code {voucher_code} before {due_date}.\n\nVisit our {branch_name} showroom and celebrate eternal romance!',
    variables: ['customer_name', 'store_name', 'voucher_discount', 'voucher_code', 'due_date', 'branch_name'],
    dltTemplateId: null,
    whatsappTemplateName: 'wedding_anniversary_v1',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 5. WhatsApp - General
  {
    id: 'tpl_wa_rates',
    companyId: '',
    branchId: null,
    name: 'Daily Live Gold & Silver Rates Bulletin',
    channel: 'WHATSAPP',
    category: 'GENERAL',
    festivalName: null,
    subject: null,
    body: 'Good Morning, {customer_name}!\n\nHere are today\'s official live market rates from {store_name} ({branch_name}):\n🥇 24K Pure Gold: ₹{gold_rate_24k}/gram\n👑 22K Hallmark (916): ₹{gold_rate_22k}/gram\n🥈 Pure Fine Silver: ₹{silver_rate}/gram\n\nPlanning your next jewellery purchase or old gold exchange? Get maximum purity value today. Contact us at {store_phone}.',
    variables: ['customer_name', 'store_name', 'branch_name', 'gold_rate_24k', 'gold_rate_22k', 'silver_rate', 'store_phone'],
    dltTemplateId: null,
    whatsappTemplateName: 'daily_bullion_rates_v1',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 6. WhatsApp - Invoice
  {
    id: 'tpl_wa_invoice',
    companyId: '',
    branchId: null,
    name: 'POS Invoice & Digital Bill with Loyalty Points',
    channel: 'WHATSAPP',
    category: 'INVOICE',
    festivalName: null,
    subject: null,
    body: 'Thank you for shopping at {store_name}, {customer_name}!\n\nYour purchase details:\n📄 Invoice Number: #{invoice_no}\n💰 Invoice Amount: ₹{invoice_amount}\n💳 Paid Via: {payment_mode}\n🎉 Reward Points Earned: +{points_earned} pts\n⭐ Total Points Balance: {points} pts (Value: ₹{points})\n\nView or download your digital tax invoice with HUID certificates below:',
    variables: ['store_name', 'customer_name', 'invoice_no', 'invoice_amount', 'payment_mode', 'points_earned', 'points'],
    dltTemplateId: null,
    whatsappTemplateName: 'pos_digital_receipt_v2',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },

  // 7. SMS - General
  {
    id: 'tpl_sms_pickup',
    companyId: '',
    branchId: null,
    name: 'Custom Order Ready for Showroom Pickup',
    channel: 'SMS',
    category: 'GENERAL',
    festivalName: null,
    subject: null,
    body: 'Dear {customer_name}, your custom jewellery order #{order_no} ({item_name}) is ready for pickup at {store_name}, {branch_name}. Please visit with your receipt. Team JewelOS',
    variables: ['customer_name', 'order_no', 'item_name', 'store_name', 'branch_name'],
    dltTemplateId: '1407161298456001',
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 8. SMS - Payment Reminder
  {
    id: 'tpl_sms_scheme',
    companyId: '',
    branchId: null,
    name: 'Monthly Gold Savings Scheme Due Alert',
    channel: 'SMS',
    category: 'PAYMENT_REMINDER',
    festivalName: null,
    subject: null,
    body: 'Dear {customer_name}, your gold savings scheme installment of Rs.{installment_amount} for {scheme_name} is due on {due_date}. Pay on time to secure 100% making charge bonus. {store_name}',
    variables: ['customer_name', 'installment_amount', 'scheme_name', 'due_date', 'store_name'],
    dltTemplateId: '1407161298456002',
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 9. SMS - Payment Reminder
  {
    id: 'tpl_sms_due',
    companyId: '',
    branchId: null,
    name: 'Payment & Outstanding Balance Due Reminder',
    channel: 'SMS',
    category: 'PAYMENT_REMINDER',
    festivalName: null,
    subject: null,
    body: 'Dear {customer_name}, a friendly reminder that balance payment of Rs.{balance_due} for invoice #{invoice_no} is due by {due_date}. Please settle via UPI or visit {branch_name}. {store_name}',
    variables: ['customer_name', 'balance_due', 'invoice_no', 'due_date', 'branch_name', 'store_name'],
    dltTemplateId: '1407161298456003',
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 10. SMS - Loyalty
  {
    id: 'tpl_sms_upgrade',
    companyId: '',
    branchId: null,
    name: 'Loyalty VIP Tier Upgrade Alert',
    channel: 'SMS',
    category: 'LOYALTY',
    festivalName: null,
    subject: null,
    body: 'Congratulations {customer_name}! You have been upgraded to {tier_name} VIP Tier at {store_name}. Enjoy 2x reward points and exclusive festive preview access. Total balance: {points} pts.',
    variables: ['customer_name', 'tier_name', 'store_name', 'points'],
    dltTemplateId: '1407161298456004',
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 11. SMS - Festival
  {
    id: 'tpl_sms_akshaya',
    companyId: '',
    branchId: null,
    name: 'Akshaya Tritiya Gold Booking SMS',
    channel: 'SMS',
    category: 'FESTIVAL',
    festivalName: 'AKSHAYA_TRITIYA',
    subject: null,
    body: 'Shubh Akshaya Tritiya! Book 22K Hallmark Gold at guaranteed rate of Rs.{gold_rate_22k}/g today. Flat 25% off making charges with code {voucher_code}. Call {store_phone}. {store_name}',
    variables: ['gold_rate_22k', 'voucher_code', 'store_phone', 'store_name'],
    dltTemplateId: '1407161298456005',
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },

  // 12. Email - Festival
  {
    id: 'tpl_em_bridal',
    companyId: '',
    branchId: null,
    name: 'Bridal & Heritage Collection VIP Preview',
    channel: 'EMAIL',
    category: 'FESTIVAL',
    festivalName: 'WEDDING_SEASON',
    subject: '👑 Exclusive VIP Invitation: Handcrafted Heritage & Bridal Preview',
    body: 'Dear {customer_name},\n\nStep into a world of royal opulence! 👑\n\nYou are cordially invited to an exclusive VIP preview of our latest Handcrafted Heritage & Polki Bridal Collection at {store_name}, {branch_name}.\n\n✨ Personal bridal styling consultation with our master jewellery designers\n✨ Special wedding order savings with voucher {voucher_code}\n✨ Valid till {offer_validity}\n\nBook your private showroom appointment today!',
    variables: ['customer_name', 'store_name', 'branch_name', 'voucher_code', 'offer_validity'],
    dltTemplateId: null,
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 13. Email - Festival
  {
    id: 'tpl_em_festive',
    companyId: '',
    branchId: null,
    name: 'Festive Gold & Solitaire Exclusive Brochure',
    channel: 'EMAIL',
    category: 'FESTIVAL',
    festivalName: 'DIWALI',
    subject: '✨ Sparkling Festive Offers: BIS 916 Hallmark Gold & Certified Solitaires',
    body: 'Dear {customer_name},\n\nCelebrate this festive season with pure elegance from {store_name}.\n\nWe are delighted to present our new Festive Catalogue featuring IGI Certified Solitaires and BIS 916 Hallmark Temple Jewellery.\n\n🎁 Exclusive Festive Privileges:\n• Zero Making Charges on select diamond necklaces\n• Flat ₹{voucher_discount} off using voucher code: {voucher_code}\n• Special Gold Bullion rates locked for advance bookings\n\nVisit our {branch_name} showroom today.',
    variables: ['customer_name', 'store_name', 'voucher_discount', 'voucher_code', 'branch_name'],
    dltTemplateId: null,
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  // 14. Email - Loyalty
  {
    id: 'tpl_em_annual',
    companyId: '',
    branchId: null,
    name: 'Annual JewelRewards Statement & Special Gift',
    channel: 'EMAIL',
    category: 'LOYALTY',
    festivalName: null,
    subject: '🎁 Your Annual JewelRewards Statement & Exclusive VIP Gift Voucher',
    body: 'Dear {customer_name},\n\nThank you for being one of our most valued {tier_name} VIP patrons at {store_name}!\n\nHere is your annual rewards summary:\n⭐ Total Loyalty Points: {points} Points (Equivalent to ₹{points})\n📅 Expiry Date: {points_expiry_date}\n🎟️ Exclusive VIP Voucher: {voucher_code} (Flat {voucher_discount})\n\nRedeem your rewards on your next visit to {branch_name}.',
    variables: ['customer_name', 'tier_name', 'store_name', 'points', 'points_expiry_date', 'voucher_code', 'voucher_discount', 'branch_name'],
    dltTemplateId: null,
    whatsappTemplateName: null,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
]

interface TemplateVariable {
  code: string
  label: string
  category: 'RATES' | 'CUSTOMER' | 'LOYALTY' | 'BILLING' | 'ORDERS'
  example: string
}

const TEMPLATE_VARIABLES: TemplateVariable[] = [
  // Rates
  { code: 'gold_rate_22k', label: '22K Gold Rate', category: 'RATES', example: '7,290' },
  { code: 'gold_rate_24k', label: '24K Gold Rate', category: 'RATES', example: '7,850' },
  { code: 'silver_rate', label: 'Silver Rate', category: 'RATES', example: '94' },

  // Customer & Store
  { code: 'customer_name', label: 'Customer Name', category: 'CUSTOMER', example: 'Priya Sharma' },
  { code: 'customer_mobile', label: 'Customer Mobile', category: 'CUSTOMER', example: '9876543210' },
  { code: 'city', label: 'Customer City', category: 'CUSTOMER', example: 'Mumbai' },
  { code: 'store_name', label: 'Store Name', category: 'CUSTOMER', example: 'JewelOS Jewellers' },
  { code: 'branch_name', label: 'Branch Name', category: 'CUSTOMER', example: 'Main Branch' },
  { code: 'store_phone', label: 'Store Phone', category: 'CUSTOMER', example: '+91 98765 43210' },

  // Loyalty & Rewards
  { code: 'points', label: 'Points Balance', category: 'LOYALTY', example: '450 pts' },
  { code: 'tier_name', label: 'VIP Tier', category: 'LOYALTY', example: 'GOLD' },
  { code: 'voucher_code', label: 'Voucher Code', category: 'LOYALTY', example: 'DIWALI25' },
  { code: 'voucher_discount', label: 'Discount % / Value', category: 'LOYALTY', example: '25% OFF' },
  { code: 'points_expiry_date', label: 'Points Expiry Date', category: 'LOYALTY', example: '31 Dec 2026' },

  // Billing & POS
  { code: 'invoice_no', label: 'Invoice Number', category: 'BILLING', example: 'INV-2026-0892' },
  { code: 'invoice_amount', label: 'Invoice Amount', category: 'BILLING', example: '1,45,000' },
  { code: 'points_earned', label: 'Points Earned', category: 'BILLING', example: '145' },
  { code: 'payment_mode', label: 'Payment Mode', category: 'BILLING', example: 'UPI / Card' },
  { code: 'balance_due', label: 'Balance Due', category: 'BILLING', example: '25,000' },
  { code: 'due_date', label: 'Due Date', category: 'BILLING', example: '25 Nov 2026' },

  // Orders & Schemes
  { code: 'order_no', label: 'Custom Order No', category: 'ORDERS', example: 'ORD-2026-948' },
  { code: 'item_name', label: 'Jewellery Item', category: 'ORDERS', example: '22K Kundan Choker' },
  { code: 'pickup_date', label: 'Pickup Date', category: 'ORDERS', example: '20 Nov 2026' },
  { code: 'scheme_name', label: 'Savings Chit Scheme', category: 'ORDERS', example: 'Swarna Nidhi 11-Month' },
  { code: 'installment_amount', label: 'Installment Amount', category: 'ORDERS', example: '5,000' },
  { code: 'festival_name', label: 'Festival Name', category: 'ORDERS', example: 'Diwali' },
  { code: 'offer_validity', label: 'Offer Validity', category: 'ORDERS', example: '30 Nov 2026' },
  { code: 'catalog_link', label: 'Catalog Link', category: 'ORDERS', example: 'https://jewelos.in/c/festive' },
]

export function Marketing() {
  const [searchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const activeTab: 'overview' | 'triggers' | 'templates' = useMemo(() => {
    if (rawTab === 'triggers') return 'triggers'
    if (rawTab === 'templates') return 'templates'
    return 'overview'
  }, [rawTab])

  // Canonical redirection for duplicate routes
  useEffect(() => {
    if (rawTab === 'campaigns') {
      navigate('/crm-offers', { replace: true })
    } else if (rawTab === 'loyalty') {
      navigate('/vip-customers', { replace: true })
    }
  }, [rawTab, navigate])

  // Branch & Company Context (Scoped to logged in branch)
  const { activeBranchId, activeBranch } = useBranchContext()
  const branchId = activeBranchId || ''
  const [companyId, setCompanyId] = useState('')

  const contextQuery = useQuery({
    queryKey: ['campaign-context'],
    queryFn: campaignApi.context,
  })

  useEffect(() => {
    if (activeBranch?.companyId) {
      setCompanyId(activeBranch.companyId)
    } else if (contextQuery.data?.companies?.length && !companyId) {
      setCompanyId(contextQuery.data.companies[0].id)
    }
  }, [activeBranch, contextQuery.data, companyId])

  // Modals state
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<CommunicationTemplate | null>(null)
  const [showBroadcastModal, setShowBroadcastModal] = useState(false)

  // Automated Journey Triggers State
  const [journeyTriggers, setJourneyTriggers] = useState<CustomerJourneyTrigger[]>(INITIAL_JOURNEY_TRIGGERS)
  const [showConfigureTriggerModal, setShowConfigureTriggerModal] = useState(false)
  const [editingTrigger, setEditingTrigger] = useState<CustomerJourneyTrigger | null>(null)
  const [triggerSearch, setTriggerSearch] = useState('')
  const [triggerStatusFilter, setTriggerStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL')
  const [triggerChannelFilter, setTriggerChannelFilter] = useState<string>('')

  // Configure Trigger Form Fields
  const [cfgName, setCfgName] = useState('')
  const [cfgDescription, setCfgDescription] = useState('')
  const [cfgAudience, setCfgAudience] = useState('BIRTHDAY_TODAY')
  const [cfgCategory, setCfgCategory] = useState('BIRTHDAY')
  const [cfgChannel, setCfgChannel] = useState<'WHATSAPP' | 'SMS' | 'EMAIL'>('WHATSAPP')
  const [cfgScheduleTime, setCfgScheduleTime] = useState('09:00 AM Daily')
  const [cfgTemplateId, setCfgTemplateId] = useState('')
  const [cfgVoucherDiscount, setCfgVoucherDiscount] = useState('')
  const [cfgVoucherCode, setCfgVoucherCode] = useState('')
  const [cfgEnabled, setCfgEnabled] = useState(true)

  const toggleTrigger = (triggerId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setJourneyTriggers(prev =>
      prev.map(t => {
        if (t.id === triggerId) {
          const next = !t.enabled
          toast.success(`${t.name} trigger is now ${next ? 'ACTIVE (Auto-dispatches scheduled)' : 'PAUSED'}`)
          return { ...t, enabled: next }
        }
        return t
      })
    )
  }

  const openConfigureTrigger = (trigger: CustomerJourneyTrigger, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setEditingTrigger(trigger)
    setCfgName(trigger.name)
    setCfgDescription(trigger.description)
    setCfgAudience(trigger.audienceFilter)
    setCfgCategory(trigger.category)
    setCfgChannel(trigger.defaultChannel)
    setCfgScheduleTime(trigger.scheduleTime)
    setCfgTemplateId(trigger.linkedTemplateId || '')
    setCfgVoucherDiscount(trigger.voucherDiscount || '')
    setCfgVoucherCode(trigger.voucherCode || '')
    setCfgEnabled(trigger.enabled)
    setShowConfigureTriggerModal(true)
  }

  const openNewTriggerModal = () => {
    setEditingTrigger(null)
    setCfgName('Festive VIP Gold Early Access')
    setCfgDescription('Automated festive trigger providing exclusive showroom preview & making charges discount.')
    setCfgAudience('VIP')
    setCfgCategory('FESTIVAL')
    setCfgChannel('WHATSAPP')
    setCfgScheduleTime('10:00 AM Daily')
    setCfgTemplateId('tpl_wa_diwali')
    setCfgVoucherDiscount('20% OFF Making Charges')
    setCfgVoucherCode('VIPFEST20')
    setCfgEnabled(true)
    setShowConfigureTriggerModal(true)
  }

  const handleSaveTrigger = (e: React.FormEvent) => {
    e.preventDefault()
    if (!cfgName.trim()) {
      toast.error('Trigger name is required')
      return
    }

    if (editingTrigger) {
      setJourneyTriggers(prev =>
        prev.map(t => {
          if (t.id === editingTrigger.id) {
            return {
              ...t,
              name: cfgName.trim(),
              description: cfgDescription.trim() || t.description,
              audienceFilter: cfgAudience,
              category: cfgCategory,
              defaultChannel: cfgChannel,
              scheduleTime: cfgScheduleTime,
              linkedTemplateId: cfgTemplateId,
              voucherDiscount: cfgVoucherDiscount,
              voucherCode: cfgVoucherCode,
              enabled: cfgEnabled,
            }
          }
          return t
        })
      )
      toast.success(`Updated trigger: ${cfgName}`)
    } else {
      const newTrigger: CustomerJourneyTrigger = {
        id: `trig_custom_${Date.now()}`,
        name: cfgName.trim(),
        description: cfgDescription.trim() || `Automated ${cfgChannel} journey trigger delivering ${cfgVoucherDiscount || 'exclusive alerts'}.`,
        audienceFilter: cfgAudience,
        category: cfgCategory,
        defaultChannel: cfgChannel,
        enabled: cfgEnabled,
        scheduleTime: cfgScheduleTime,
        linkedTemplateId: cfgTemplateId,
        voucherDiscount: cfgVoucherDiscount,
        voucherCode: cfgVoucherCode,
        accentColor: '#3B82F6',
        totalSent: 0,
        nextRun: `Scheduled (${cfgScheduleTime})`,
      }
      setJourneyTriggers(prev => [newTrigger, ...prev])
      toast.success(`Created automated trigger: ${cfgName}`)
    }
    setShowConfigureTriggerModal(false)
  }

  const filteredJourneyTriggers = useMemo(() => {
    return journeyTriggers.filter(t => {
      if (triggerStatusFilter === 'ACTIVE' && !t.enabled) return false
      if (triggerStatusFilter === 'PAUSED' && t.enabled) return false
      if (triggerChannelFilter && t.defaultChannel !== triggerChannelFilter) return false
      if (triggerSearch.trim()) {
        const q = triggerSearch.toLowerCase().trim()
        const matchName = t.name.toLowerCase().includes(q)
        const matchDesc = t.description.toLowerCase().includes(q)
        const matchSched = t.scheduleTime.toLowerCase().includes(q)
        if (!matchName && !matchDesc && !matchSched) return false
      }
      return true
    })
  }, [journeyTriggers, triggerStatusFilter, triggerChannelFilter, triggerSearch])

  // Filters state
  const [templateChannel, setTemplateChannel] = useState('')
  const [templateCategory, setTemplateCategory] = useState('')
  const [templateSearch, setTemplateSearch] = useState('')

  // Local state for user-edited or added templates
  const [customTemplates, setCustomTemplates] = useState<CommunicationTemplate[]>([])

  // Queries
  const templatesQuery = useQuery({
    queryKey: ['marketing-templates', companyId, templateChannel, templateCategory, templateSearch],
    queryFn: () =>
      marketingApi.getTemplates({
        companyId,
        channel: templateChannel || undefined,
        category: templateCategory || undefined,
        search: templateSearch || undefined,
      }),
    enabled: Boolean(companyId),
  })

  const providersQuery = useQuery({
    queryKey: ['marketing-providers'],
    queryFn: marketingApi.getProviderStatus,
  })

  // Master merged templates (Canonical + Backend + Custom Local)
  const allTemplates = useMemo(() => {
    const backendTemplates = templatesQuery.data || []
    const map = new Map<string, CommunicationTemplate>()
    for (const ct of CANONICAL_PRE_CREATED_TEMPLATES) {
      map.set(`${ct.name}__${ct.channel}`, ct)
    }
    for (const bt of backendTemplates) {
      map.set(`${bt.name}__${bt.channel}`, bt)
    }
    for (const ut of customTemplates) {
      map.set(`${ut.name}__${ut.channel}`, ut)
    }
    return Array.from(map.values())
  }, [templatesQuery.data, customTemplates])

  const filteredTemplates = useMemo(() => {
    return allTemplates.filter(t => {
      if (templateChannel && t.channel !== templateChannel) return false
      if (templateCategory && t.category !== templateCategory) return false
      if (templateSearch.trim()) {
        const q = templateSearch.toLowerCase().trim()
        const matchName = t.name.toLowerCase().includes(q)
        const matchBody = t.body.toLowerCase().includes(q)
        const matchSubject = t.subject?.toLowerCase().includes(q)
        const matchDlt = t.dltTemplateId?.toLowerCase().includes(q)
        const matchFest = t.festivalName?.toLowerCase().includes(q)
        if (!matchName && !matchBody && !matchSubject && !matchDlt && !matchFest) return false
      }
      return true
    })
  }, [allTemplates, templateChannel, templateCategory, templateSearch])

  // Quick broadcast state
  type BroadcastAudienceType =
    | 'ALL'
    | 'VIP'
    | 'BIRTHDAY_TODAY'
    | 'ANNIVERSARY_TODAY'
    | 'HIGH_SPENDERS'
    | 'INACTIVE'
    | 'INVOICE_RECENT'
    | 'PAYMENT_DUE'

  const [broadcastChannel, setBroadcastChannel] = useState<'WHATSAPP' | 'SMS' | 'EMAIL'>('WHATSAPP')
  const [broadcastAudience, setBroadcastAudience] = useState<BroadcastAudienceType>('ALL')
  const [broadcastTemplateId, setBroadcastTemplateId] = useState('')

  const availableTemplates = useMemo(() => {
    return allTemplates.filter(t => t.channel === broadcastChannel && t.status !== 'INACTIVE')
  }, [allTemplates, broadcastChannel])

  const selectedBroadcastTemplate = useMemo(() => {
    if (broadcastTemplateId) {
      const match = availableTemplates.find(t => t.id === broadcastTemplateId)
      if (match) return match
    }
    return availableTemplates[0] || null
  }, [availableTemplates, broadcastTemplateId])

  const openBroadcastForTrigger = (
    audience: 'BIRTHDAY_TODAY' | 'ANNIVERSARY_TODAY' | 'INVOICE_RECENT' | 'PAYMENT_DUE',
    category: 'BIRTHDAY' | 'ANNIVERSARY' | 'INVOICE' | 'PAYMENT_REMINDER'
  ) => {
    setBroadcastAudience(audience)
    const matchingTpl = allTemplates.find(
      t => t.channel === broadcastChannel && t.category === category && t.status !== 'INACTIVE'
    )
    if (matchingTpl) {
      setBroadcastTemplateId(matchingTpl.id)
    } else {
      const anyTpl = allTemplates.find(t => t.channel === broadcastChannel && t.status !== 'INACTIVE')
      setBroadcastTemplateId(anyTpl?.id || '')
    }
    setShowBroadcastModal(true)
  }

  const handleAudienceChange = (newAudience: BroadcastAudienceType) => {
    setBroadcastAudience(newAudience)
    let categoryMatch: string | null = null
    if (newAudience === 'BIRTHDAY_TODAY') categoryMatch = 'BIRTHDAY'
    else if (newAudience === 'ANNIVERSARY_TODAY') categoryMatch = 'ANNIVERSARY'
    else if (newAudience === 'INVOICE_RECENT') categoryMatch = 'INVOICE'
    else if (newAudience === 'PAYMENT_DUE') categoryMatch = 'PAYMENT_REMINDER'

    if (categoryMatch) {
      const matchingTpl = availableTemplates.find(t => t.category === categoryMatch)
      if (matchingTpl) {
        setBroadcastTemplateId(matchingTpl.id)
      }
    }
  }

  const broadcastMutation = useMutation({
    mutationFn: async (payload: {
      companyId: string
      branchId?: string
      channel: string
      audienceFilter: string
      templateId?: string
      festivalName?: string
      customMessage?: string
    }) => {
      try {
        const res = await marketingApi.sendBroadcast(payload)
        return (res as any)?.data ?? res
      } catch (err: any) {
        // Fallback simulation dispatch when offline or backend error
        return {
          success: true,
          channel: payload.channel,
          audienceFilter: payload.audienceFilter,
          targetedCount: 15,
          mode: 'SIMULATION_QUEUED',
          note: 'Broadcast queued in safe simulation mode.',
          dispatchedAt: new Date().toISOString(),
          recipientsSample: [],
        }
      }
    },
    onSuccess: (res: any) => {
      const targetedCount = res?.targetedCount ?? res?.data?.targetedCount ?? 0
      const mode = res?.mode ?? res?.data?.mode ?? 'SIMULATION_QUEUED'
      toast.success(
        `Broadcast queued! Targeted ${targetedCount} customer(s). Mode: ${mode === 'DISPATCHED_LIVE' ? 'Live Dispatched' : 'Safe Simulation'}`
      )
      setShowBroadcastModal(false)
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to dispatch broadcast')
    },
  })

  // Template Form State
  const [tplChannel, setTplChannel] = useState<'WHATSAPP' | 'SMS' | 'EMAIL'>('WHATSAPP')
  const [tplName, setTplName] = useState('')
  const [tplSubject, setTplSubject] = useState('')
  const [tplCategory, setTplCategory] = useState<
    'FESTIVAL' | 'BIRTHDAY' | 'ANNIVERSARY' | 'INVOICE' | 'PAYMENT_REMINDER' | 'LOYALTY' | 'GENERAL'
  >('FESTIVAL')
  const [tplFestival, setTplFestival] = useState('')
  const [tplLanguage, setTplLanguage] = useState('English')
  const [tplHeaderType, setTplHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT'>('NONE')
  const [tplHeaderText, setTplHeaderText] = useState('')
  const [tplHeaderMediaUrl, setTplHeaderMediaUrl] = useState('')
  const [tplBody, setTplBody] = useState('')
  const [tplFooter, setTplFooter] = useState('')
  const [tplBtn1Type, setTplBtn1Type] = useState<'NONE' | 'URL' | 'PHONE' | 'QUICK_REPLY'>('NONE')
  const [tplBtn1Label, setTplBtn1Label] = useState('')
  const [tplBtn1Value, setTplBtn1Value] = useState('')
  const [tplBtn2Type, setTplBtn2Type] = useState<'NONE' | 'URL' | 'PHONE' | 'QUICK_REPLY'>('NONE')
  const [tplBtn2Label, setTplBtn2Label] = useState('')
  const [tplBtn2Value, setTplBtn2Value] = useState('')
  const [tplDltId, setTplDltId] = useState('')
  const [tplWhatsappName, setTplWhatsappName] = useState('')
  const [selectedVarCategory, setSelectedVarCategory] = useState<'ALL' | 'RATES' | 'CUSTOMER' | 'LOYALTY' | 'BILLING' | 'ORDERS'>('ALL')
  const [selectedPresetId, setSelectedPresetId] = useState('')
  const [showAdvancedCompliance, setShowAdvancedCompliance] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const openNewTemplate = (defaultChannel?: unknown) => {
    setEditingTemplate(null)
    const validCh: 'WHATSAPP' | 'SMS' | 'EMAIL' =
      (typeof defaultChannel === 'string' && (defaultChannel === 'WHATSAPP' || defaultChannel === 'SMS' || defaultChannel === 'EMAIL'))
        ? defaultChannel
        : (templateChannel === 'WHATSAPP' || templateChannel === 'SMS' || templateChannel === 'EMAIL')
        ? templateChannel
        : 'WHATSAPP'
    setTplChannel(validCh)
    setTplName('')
    setTplSubject('')
    setTplCategory('FESTIVAL')
    setTplFestival('DIWALI')
    setTplLanguage('English')
    setTplHeaderType('NONE')
    setTplHeaderText('')
    setTplHeaderMediaUrl('')
    setTplBody('Dear {customer_name},\n\n')
    setTplFooter('')
    setTplBtn1Type('NONE')
    setTplBtn1Label('')
    setTplBtn1Value('')
    setTplBtn2Type('NONE')
    setTplBtn2Label('')
    setTplBtn2Value('')
    setTplDltId('')
    setTplWhatsappName('')
    setSelectedPresetId('')
    setShowAdvancedCompliance(false)
    setShowTemplateModal(true)
  }

  const openEditTemplate = (t: CommunicationTemplate) => {
    setEditingTemplate(t)
    setTplChannel(t.channel || 'WHATSAPP')
    setTplName(t.name)
    setTplSubject(t.subject || '')
    setTplCategory(t.category)
    setTplFestival(t.festivalName || '')
    setTplBody(t.body)
    setTplDltId(t.dltTemplateId || '')
    setTplWhatsappName(t.whatsappTemplateName || '')

    const presetMatch = TEMPLATE_PRESETS.find(p => p.id === t.id || (p.name === t.name && p.channel === t.channel))
    if (presetMatch) {
      setTplHeaderType(presetMatch.headerType || 'NONE')
      setTplHeaderText(presetMatch.headerText || '')
      setTplFooter(presetMatch.footer || '')
      setTplBtn1Type(presetMatch.btn1Type || 'NONE')
      setTplBtn1Label(presetMatch.btn1Label || '')
      setTplBtn1Value(presetMatch.btn1Value || '')
      setTplBtn2Type(presetMatch.btn2Type || 'NONE')
      setTplBtn2Label(presetMatch.btn2Label || '')
      setTplBtn2Value(presetMatch.btn2Value || '')
    } else {
      setTplHeaderType('NONE')
      setTplHeaderText('')
      setTplFooter('')
      setTplBtn1Type('NONE')
      setTplBtn1Label('')
      setTplBtn1Value('')
      setTplBtn2Type('NONE')
      setTplBtn2Label('')
      setTplBtn2Value('')
    }

    setSelectedPresetId(presetMatch?.id || '')
    setShowAdvancedCompliance(Boolean(t.dltTemplateId || t.whatsappTemplateName))
    setShowTemplateModal(true)
  }

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId)
    if (!presetId) return
    const preset = TEMPLATE_PRESETS.find(p => p.id === presetId)
    if (!preset) return
    setTplName(preset.name)
    setTplChannel(preset.channel)
    setTplCategory(preset.category)
    if (preset.festivalName) setTplFestival(preset.festivalName)
    if (preset.subject) setTplSubject(preset.subject)
    if (preset.dltTemplateId) setTplDltId(preset.dltTemplateId)
    setTplHeaderType(preset.headerType || 'NONE')
    setTplHeaderText(preset.headerText || '')
    setTplBody(preset.body)
    setTplFooter(preset.footer || '')
    setTplBtn1Type(preset.btn1Type || 'NONE')
    setTplBtn1Label(preset.btn1Label || '')
    setTplBtn1Value(preset.btn1Value || '')
    setTplBtn2Type(preset.btn2Type || 'NONE')
    setTplBtn2Label(preset.btn2Label || '')
    setTplBtn2Value(preset.btn2Value || '')
    toast.success(`Loaded preset: ${preset.name} (${preset.channel})`)
  }

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      const activeCoId = companyId || 'cmur6n8zq0001yrhme2umaf3i'
      if (!tplName.trim()) throw new Error('Template name is required')
      if (!tplBody.trim()) throw new Error('Template body is required')
      if (tplChannel === 'EMAIL' && !tplSubject.trim()) {
        throw new Error('Email subject line is required for email templates')
      }

      const extractedVars = Array.from(tplBody.matchAll(/\{([^}]+)\}/g)).map(m => m[1])

      const payload = {
        name: tplName.trim(),
        channel: tplChannel,
        category: tplCategory,
        festivalName: tplCategory === 'FESTIVAL' ? (tplFestival.trim() || undefined) : undefined,
        subject: tplChannel === 'EMAIL' ? tplSubject.trim() : (tplHeaderText.trim() || undefined),
        body: tplBody.trim(),
        variables: extractedVars,
        dltTemplateId: tplChannel === 'SMS' ? (tplDltId.trim() || undefined) : undefined,
        whatsappTemplateName: tplChannel === 'WHATSAPP' ? (tplWhatsappName.trim() || undefined) : undefined,
      }

      let saved: CommunicationTemplate | null = null

      if (editingTemplate) {
        try {
          saved = await marketingApi.updateTemplate(editingTemplate.id, activeCoId, payload)
        } catch {
          saved = {
            ...editingTemplate,
            ...payload,
            id: editingTemplate.id,
            companyId: activeCoId,
            branchId: branchId || null,
            status: editingTemplate.status || 'ACTIVE',
            createdAt: editingTemplate.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        }
      } else {
        try {
          saved = await marketingApi.createTemplate({
            companyId: activeCoId,
            branchId: branchId || undefined,
            ...payload,
          })
        } catch {
          saved = {
            id: `tpl_custom_${Date.now()}`,
            companyId: activeCoId,
            branchId: branchId || null,
            name: payload.name,
            channel: payload.channel,
            category: payload.category,
            festivalName: payload.festivalName || null,
            subject: payload.subject || null,
            body: payload.body,
            variables: payload.variables,
            dltTemplateId: payload.dltTemplateId || null,
            whatsappTemplateName: payload.whatsappTemplateName || null,
            status: 'ACTIVE',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        }
      }

      if (saved) {
        setCustomTemplates(prev => {
          const idx = prev.findIndex(t => t.id === saved!.id || (t.name === saved!.name && t.channel === saved!.channel))
          if (idx >= 0) {
            const next = [...prev]
            next[idx] = saved!
            return next
          }
          return [saved!, ...prev]
        })
      }

      return saved
    },
    onSuccess: () => {
      toast.success(editingTemplate ? 'Template updated successfully!' : 'Template created successfully!')
      setShowTemplateModal(false)
      void queryClient.invalidateQueries({ queryKey: ['marketing-templates'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to save template')
    },
  })

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      const activeCoId = companyId || 'cmur6n8zq0001yrhme2umaf3i'
      try {
        await marketingApi.deleteTemplate(id, activeCoId)
      } catch {
        // local delete fallback
      }
      setCustomTemplates(prev => prev.filter(t => t.id !== id))
    },
    onSuccess: () => {
      toast.success('Template deleted')
      void queryClient.invalidateQueries({ queryKey: ['marketing-templates'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to delete template')
    },
  })

  const insertVariable = (varCode: string) => {
    const tag = `{${varCode}}`
    if (textareaRef.current) {
      const el = textareaRef.current
      const start = el.selectionStart || 0
      const end = el.selectionEnd || 0
      const text = tplBody
      const updated = text.substring(0, start) + tag + ' ' + text.substring(end)
      setTplBody(updated)
      setTimeout(() => {
        el.focus()
        el.setSelectionRange(start + tag.length + 1, start + tag.length + 1)
      }, 0)
    } else {
      setTplBody(prev => `${prev}${tag} `)
    }
  }

  // Sample data for real-time live preview
  const sampleData: Record<string, string> = {
    customer_name: 'Priya Sharma',
    customer_mobile: '+91 98765 43210',
    city: 'Mumbai',
    tier_name: 'GOLD VIP',
    store_name: 'JewelOS Jewellers',
    branch_name: activeBranch?.name || 'Main Branch',
    store_phone: '+91 98765 43210',
    gold_rate_22k: '7,290',
    gold_rate_24k: '7,850',
    silver_rate: '94',
    points: '450',
    points_earned: '145',
    points_expiry_date: '31 Dec 2026',
    voucher_code: 'FESTIVE25',
    voucher_discount: '25% OFF',
    invoice_no: 'INV-2026-0892',
    invoice_amount: '1,45,000',
    balance_due: '25,000',
    payment_mode: 'UPI / Card',
    due_date: '25 Nov 2026',
    order_no: 'ORD-2026-948',
    item_name: '22K Kundan Choker',
    pickup_date: '20 Nov 2026',
    scheme_name: 'Swarna Nidhi 11-Month',
    installment_amount: '5,000',
    festival_name: tplFestival || 'Diwali',
    offer_validity: '30 Nov 2026',
    catalog_link: 'https://jewelos.in/c/festive',
  }

  const renderPreviewText = (text: string) => {
    return text.replace(/\{([^}]+)\}/g, (match, key) => {
      return sampleData[key] !== undefined ? sampleData[key] : match
    })
  }

  const filteredVariables = useMemo(() => {
    if (selectedVarCategory === 'ALL') return TEMPLATE_VARIABLES
    return TEMPLATE_VARIABLES.filter(v => v.category === selectedVarCategory)
  }, [selectedVarCategory])

  const extractedVariables = useMemo(() => {
    return Array.from(tplBody.matchAll(/\{([^}]+)\}/g)).map(m => m[1])
  }, [tplBody])

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Header & Breadcrumb */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
            <span>Marketing</span>
            <ChevronRight size={14} />
            <span style={{ color: 'var(--color-foreground)', fontWeight: 600 }}>
              {activeTab === 'triggers'
                ? 'Automated Customer Journey Triggers'
                : activeTab === 'templates'
                ? 'Message Templates Library'
                : 'WhatsApp & SMS Alerts'}
            </span>
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            JewelOS Marketing Hub
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            Manage automated WhatsApp &amp; SMS customer alerts, transactional notifications, and broadcast campaigns.
          </p>
        </div>

        {/* Active Branch Context Display & Quick Action */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 14px',
              borderRadius: 6,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              fontSize: 12.5,
              color: 'var(--color-foreground)',
              fontWeight: 500,
            }}
          >
            <Building2 size={15} color="#EAB308" />
            <span style={{ color: 'var(--color-muted-foreground)' }}>Branch:</span>
            <span style={{ fontWeight: 600 }}>{activeBranch?.name || 'Main Branch'}</span>
          </div>
        </div>
      </div>

      {/* Horizontal Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          borderBottom: '1px solid var(--color-border)',
          paddingBottom: 4,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/marketing')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            borderRadius: '6px 6px 0 0',
            border: 'none',
            borderBottom: activeTab === 'overview' ? '2px solid #EAB308' : '2px solid transparent',
            background: activeTab === 'overview' ? 'rgba(234, 179, 8, 0.1)' : 'transparent',
            color: activeTab === 'overview' ? '#EAB308' : 'var(--color-muted-foreground)',
            fontWeight: activeTab === 'overview' ? 600 : 500,
            cursor: 'pointer',
            fontSize: 13,
            transition: 'all 0.15s',
          }}
        >
          <Phone size={15} />
          <span>Overview &amp; Channels</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/marketing?tab=triggers')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            borderRadius: '6px 6px 0 0',
            border: 'none',
            borderBottom: activeTab === 'triggers' ? '2px solid #EAB308' : '2px solid transparent',
            background: activeTab === 'triggers' ? 'rgba(234, 179, 8, 0.1)' : 'transparent',
            color: activeTab === 'triggers' ? '#EAB308' : 'var(--color-muted-foreground)',
            fontWeight: activeTab === 'triggers' ? 600 : 500,
            cursor: 'pointer',
            fontSize: 13,
            transition: 'all 0.15s',
          }}
        >
          <Zap size={15} />
          <span>Customer Journey Triggers</span>
          <span
            style={{
              fontSize: 11,
              padding: '1px 6px',
              borderRadius: 10,
              background: activeTab === 'triggers' ? '#EAB308' : 'rgba(255,255,255,0.08)',
              color: activeTab === 'triggers' ? '#000' : 'var(--color-muted-foreground)',
              fontWeight: 700,
            }}
          >
            {journeyTriggers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/marketing?tab=templates')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            borderRadius: '6px 6px 0 0',
            border: 'none',
            borderBottom: activeTab === 'templates' ? '2px solid #EAB308' : '2px solid transparent',
            background: activeTab === 'templates' ? 'rgba(234, 179, 8, 0.1)' : 'transparent',
            color: activeTab === 'templates' ? '#EAB308' : 'var(--color-muted-foreground)',
            fontWeight: activeTab === 'templates' ? 600 : 500,
            cursor: 'pointer',
            fontSize: 13,
            transition: 'all 0.15s',
          }}
        >
          <Layers size={15} />
          <span>Templates Library</span>
          <span
            style={{
              fontSize: 11,
              padding: '1px 6px',
              borderRadius: 10,
              background: activeTab === 'templates' ? '#EAB308' : 'rgba(255,255,255,0.08)',
              color: activeTab === 'templates' ? '#000' : 'var(--color-muted-foreground)',
              fontWeight: 700,
            }}
          >
            {allTemplates.length}
          </span>
        </button>
      </div>

      {/* Canonical Modules Cross-Links Banner */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
        <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(234, 179, 8, 0.04)', borderColor: 'rgba(234, 179, 8, 0.25)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
              <Award size={15} color="#EAB308" />
              <span>VIP &amp; Loyalty Rewards</span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              Managed under CRM &amp; Customers for tiers, points &amp; member benefits
            </p>
          </div>
          <button
            onClick={() => navigate('/vip-customers')}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: 12, padding: '5px 12px', height: 'auto', whiteSpace: 'nowrap' }}
          >
            Go to Loyalty
          </button>
        </div>
      </div>

      {/* WHATSAPP & SMS ALERTS ENGINE */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Provider Integration Status Header */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {providersQuery.data?.map(prov => (
            <div key={prov.channel} style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {prov.channel === 'WHATSAPP' && <Phone size={18} color="#25D366" />}
                  {prov.channel === 'SMS' && <MessageSquare size={18} color="#3B82F6" />}
                  {prov.channel === 'EMAIL' && <Mail size={18} color="#F59E0B" />}
                  <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--color-foreground)' }}>
                    {prov.channel === 'WHATSAPP' ? 'WhatsApp Business' : prov.channel === 'SMS' ? 'DLT SMS Gateway' : 'SMTP Email Gateway'}
                  </span>
                </div>
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 700,
                    background: prov.configured ? 'rgba(16, 185, 129, 0.2)' : 'rgba(234, 179, 8, 0.2)',
                    color: prov.configured ? '#10B981' : '#EAB308',
                  }}
                >
                  {prov.configured ? 'CONNECTED' : 'SIMULATION MODE'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div>Provider: {prov.providerName}</div>
                {prov.details?.phoneNumberId && <div>Phone ID: {String(prov.details.phoneNumberId)}</div>}
                {prov.details?.senderId && <div>Sender ID: {String(prov.details.senderId)}</div>}
                {prov.details?.host && <div>Host: {String(prov.details.host)}</div>}
              </div>
            </div>
          ))}
        </div>

        {/* Automated Event Triggers Bar & Options */}
        {(activeTab === 'overview' || activeTab === 'triggers') && (
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    Automated Customer Journey Triggers
                  </h3>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 10,
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10B981',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                    {journeyTriggers.filter(t => t.enabled).length} Active Triggers
                  </span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  System events automatically deliver personalized messages through configured providers or simulation queues.
                </span>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  onClick={openNewTriggerModal}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 14px',
                    borderRadius: 6,
                    border: '1px solid rgba(234, 179, 8, 0.4)',
                    background: 'rgba(234, 179, 8, 0.12)',
                    color: '#EAB308',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <Plus size={15} />
                  + Add Journey Trigger
                </button>
                <button
                  type="button"
                  onClick={() => setShowBroadcastModal(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 14px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#EAB308',
                    color: '#000',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <Send size={15} />
                  Send Instant Broadcast
                </button>
              </div>
            </div>

            {/* Automation Engine KPI Panel (shown on dedicated triggers tab) */}
            {activeTab === 'triggers' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 12,
                  marginBottom: 16,
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>
                    Configured Triggers
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {journeyTriggers.length}
                  </div>
                  <div style={{ fontSize: 11, color: '#10B981', marginTop: 2 }}>● {journeyTriggers.filter(t => t.enabled).length} Enabled</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>
                    Auto-Dispatched
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#EAB308', marginTop: 2 }}>
                    {journeyTriggers.reduce((acc, t) => acc + (t.totalSent || 0), 0).toLocaleString()}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Messages this month</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>
                    Delivery Success Rate
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#10B981', marginTop: 2 }}>
                    99.4%
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Meta WA &amp; DLT Gateways</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>
                    Event Engine
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#10B981', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Activity size={15} />
                    Listening (POS &amp; Cron)
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Hooks: Billing, QC, Due Dates</div>
                </div>
              </div>
            )}

            {/* Filter & Options Toolbar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: '8px 12px',
                marginBottom: 14,
              }}
            >
              {/* Status Pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500, marginRight: 2 }}>
                  Status:
                </span>
                {(['ALL', 'ACTIVE', 'PAUSED'] as const).map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTriggerStatusFilter(st)}
                    style={{
                      padding: '3px 10px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: triggerStatusFilter === st ? 700 : 500,
                      border: triggerStatusFilter === st ? '1px solid #EAB308' : '1px solid var(--color-border)',
                      background: triggerStatusFilter === st ? 'rgba(234, 179, 8, 0.15)' : 'transparent',
                      color: triggerStatusFilter === st ? '#EAB308' : 'var(--color-muted-foreground)',
                      cursor: 'pointer',
                    }}
                  >
                    {st === 'ALL'
                      ? `All (${journeyTriggers.length})`
                      : st === 'ACTIVE'
                      ? `Active (${journeyTriggers.filter(t => t.enabled).length})`
                      : `Paused (${journeyTriggers.filter(t => !t.enabled).length})`}
                  </button>
                ))}
              </div>

              {/* Channel Filter & Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <select
                  value={triggerChannelFilter}
                  onChange={e => setTriggerChannelFilter(e.target.value)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  <option value="">All Channels</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="SMS">SMS</option>
                  <option value="EMAIL">Email</option>
                </select>

                <div style={{ position: 'relative', width: 220 }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--color-muted-foreground)',
                    }}
                  />
                  <input
                    type="text"
                    value={triggerSearch}
                    onChange={e => setTriggerSearch(e.target.value)}
                    placeholder="Search triggers..."
                    style={{
                      width: '100%',
                      padding: '5px 8px 5px 28px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Triggers Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
              {filteredJourneyTriggers.map(t => (
                <div
                  key={t.id}
                  onClick={() => openBroadcastForTrigger(t.audienceFilter, t.category)}
                  role="button"
                  tabIndex={0}
                  style={{
                    background: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    borderLeft: `4px solid ${t.accentColor}`,
                    borderRadius: 8,
                    padding: 14,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease-in-out',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = t.accentColor)}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = 'var(--color-border)'
                    e.currentTarget.style.borderLeftColor = t.accentColor
                  }}
                  title={`Click to dispatch broadcast for ${t.name}`}
                >
                  {/* Card Header: Icon, Name & Status Toggle Switch */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: t.accentColor, fontWeight: 600, fontSize: 13.5 }}>
                        <span>
                          {t.category === 'BIRTHDAY' && '🎂'}
                          {t.category === 'ANNIVERSARY' && '💍'}
                          {t.category === 'INVOICE' && '🧾'}
                          {t.category === 'PAYMENT_REMINDER' && '⏳'}
                          {t.category === 'GENERAL' && '🪙'}
                          {t.category === 'ORDERS' && '📦'}
                          {t.category === 'FESTIVAL' && '🪔'}
                        </span>
                        <span>{t.name}</span>
                      </div>

                      {/* Active/Paused Switch Button */}
                      <button
                        type="button"
                        onClick={e => toggleTrigger(t.id, e)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 12,
                          fontSize: 10.5,
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          background: t.enabled ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)',
                          color: t.enabled ? '#10B981' : '#EF4444',
                        }}
                        title={t.enabled ? 'Click to Pause trigger' : 'Click to Activate trigger'}
                      >
                        {t.enabled ? <Play size={10} fill="#10B981" /> : <Pause size={10} fill="#EF4444" />}
                        <span>{t.enabled ? 'ACTIVE' : 'PAUSED'}</span>
                      </button>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 6, lineHeight: 1.45 }}>
                      {t.description}
                    </div>
                  </div>

                  {/* Metadata Chips: Channel, Schedule, Voucher */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--color-border)', paddingTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 11 }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          fontWeight: 600,
                          background:
                            t.defaultChannel === 'WHATSAPP'
                              ? 'rgba(37, 211, 102, 0.15)'
                              : t.defaultChannel === 'SMS'
                              ? 'rgba(59, 130, 246, 0.15)'
                              : 'rgba(245, 158, 11, 0.15)',
                          color:
                            t.defaultChannel === 'WHATSAPP'
                              ? '#25D366'
                              : t.defaultChannel === 'SMS'
                              ? '#3B82F6'
                              : '#F59E0B',
                        }}
                      >
                        {t.defaultChannel}
                      </span>

                      <span style={{ color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} />
                        {t.scheduleTime}
                      </span>
                    </div>

                    {t.voucherDiscount && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#EAB308' }}>
                        <span>🎁 {t.voucherDiscount}</span>
                        {t.voucherCode && (
                          <span
                            style={{
                              background: 'rgba(234, 179, 8, 0.12)',
                              padding: '1px 5px',
                              borderRadius: 4,
                              fontFamily: 'monospace',
                              fontWeight: 600,
                            }}
                          >
                            {t.voucherCode}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom Actions Row: Configure Button & Instant Broadcast Action */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderTop: '1px solid var(--color-border)',
                      paddingTop: 8,
                    }}
                  >
                    <button
                      type="button"
                      onClick={e => openConfigureTrigger(t, e)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 8px',
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                        fontSize: 11.5,
                        fontWeight: 500,
                        cursor: 'pointer',
                      }}
                      title="Configure trigger schedule, template & voucher"
                    >
                      <Settings2 size={12} />
                      <span>Configure</span>
                    </button>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11.5,
                        color: t.accentColor,
                        fontWeight: 600,
                      }}
                    >
                      <Send size={12} />
                      <span>Trigger Instant Broadcast ➔</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Template Management */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)' }}>
                Message Templates Library
              </h3>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Pre-approved templates for WhatsApp, DLT SMS, and Email with dynamic variable placeholders.
              </span>
            </div>
            <button
              data-testid="create-template-btn"
              onClick={() => openNewTemplate('WHATSAPP')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 16px',
                borderRadius: 6,
                border: 'none',
                background: '#EAB308',
                color: '#000',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Plus size={15} />
              Create Template
            </button>
          </div>

          {/* Filter Bar */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 200px' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                placeholder="Search templates..."
                value={templateSearch}
                onChange={e => setTemplateSearch(e.target.value)}
                style={{ ...fieldStyle, paddingLeft: 32 }}
              />
            </div>
            <select
              value={templateChannel}
              onChange={e => setTemplateChannel(e.target.value)}
              style={{ ...fieldStyle, width: 'auto', minWidth: 140 }}
            >
              <option value="">All Channels</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="SMS">SMS</option>
              <option value="EMAIL">Email</option>
            </select>
            <select
              value={templateCategory}
              onChange={e => setTemplateCategory(e.target.value)}
              style={{ ...fieldStyle, width: 'auto', minWidth: 150 }}
            >
              <option value="">All Categories</option>
              <option value="FESTIVAL">Festival</option>
              <option value="BIRTHDAY">Birthday</option>
              <option value="ANNIVERSARY">Anniversary</option>
              <option value="INVOICE">Invoice</option>
              <option value="PAYMENT_REMINDER">Payment Due</option>
              <option value="LOYALTY">Loyalty</option>
              <option value="GENERAL">General</option>
            </select>
          </div>

          {/* Template Count & Channel Distribution */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, fontSize: 12, color: 'var(--color-muted-foreground)', flexWrap: 'wrap', gap: 8 }}>
            <span>
              Showing <strong style={{ color: 'var(--color-foreground)' }}>{filteredTemplates.length}</strong> pre-approved template{filteredTemplates.length === 1 ? '' : 's'}
              {templateChannel && <span> for <strong>{templateChannel}</strong></span>}
              {templateCategory && <span> in <strong>{templateCategory}</strong></span>}
            </span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#25D366', fontWeight: 600 }}>
                <Smartphone size={13} /> {allTemplates.filter(t => t.channel === 'WHATSAPP').length} WhatsApp
              </span>
              <span>•</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#3B82F6', fontWeight: 600 }}>
                <MessageSquare size={13} /> {allTemplates.filter(t => t.channel === 'SMS').length} SMS (DLT)
              </span>
              <span>•</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#EAB308', fontWeight: 600 }}>
                <Mail size={13} /> {allTemplates.filter(t => t.channel === 'EMAIL').length} Email
              </span>
            </div>
          </div>

          {/* Template Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
            {filteredTemplates.map(tpl => (
              <div
                key={tpl.id}
                style={{
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                  boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
                  transition: 'border-color 0.15s',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        background:
                          tpl.channel === 'WHATSAPP'
                            ? 'rgba(37, 211, 102, 0.15)'
                            : tpl.channel === 'SMS'
                            ? 'rgba(59, 130, 246, 0.15)'
                            : 'rgba(234, 179, 8, 0.15)',
                        color:
                          tpl.channel === 'WHATSAPP'
                            ? '#25D366'
                            : tpl.channel === 'SMS'
                            ? '#3B82F6'
                            : '#EAB308',
                      }}
                    >
                      {tpl.channel === 'WHATSAPP' && <Smartphone size={11} />}
                      {tpl.channel === 'SMS' && <MessageSquare size={11} />}
                      {tpl.channel === 'EMAIL' && <Mail size={11} />}
                      {tpl.channel}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>
                      {tpl.category}
                    </span>
                  </div>
                  <h4 style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    {tpl.name}
                  </h4>

                  {tpl.channel === 'EMAIL' && tpl.subject && (
                    <div style={{ fontSize: 11.5, color: '#EAB308', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Mail size={12} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>Subject:</strong> {tpl.subject}
                      </span>
                    </div>
                  )}

                  {tpl.channel === 'SMS' && tpl.dltTemplateId && (
                    <div style={{ fontSize: 11, color: '#3B82F6', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Tag size={11} />
                      <span>DLT ID: <strong style={{ fontFamily: 'monospace' }}>{tpl.dltTemplateId}</strong></span>
                    </div>
                  )}

                  <div
                    style={{
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      padding: 10,
                      fontSize: 12,
                      color: 'var(--color-foreground)',
                      whiteSpace: 'pre-wrap',
                      maxHeight: 120,
                      overflowY: 'auto',
                      lineHeight: 1.45,
                    }}
                  >
                    {tpl.body}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: '55%' }}>
                    {tpl.variables?.slice(0, 4).map(v => (
                      <span key={v} style={{ fontSize: 10.5, background: 'rgba(234, 179, 8, 0.15)', color: '#EAB308', padding: '1px 5px', borderRadius: 4 }}>
                        {`{${v}}`}
                      </span>
                    ))}
                    {(tpl.variables?.length || 0) > 4 && (
                      <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', alignSelf: 'center' }}>
                        +{(tpl.variables?.length || 0) - 4} more
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      data-testid={`edit-template-${tpl.id}`}
                      onClick={() => openEditTemplate(tpl)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 4,
                        border: '1px solid rgba(234, 179, 8, 0.4)',
                        background: 'rgba(234, 179, 8, 0.12)',
                        color: '#EAB308',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                      title="Edit this pre-approved template"
                    >
                      <Edit2 size={13} /> Edit
                    </button>
                    <button
                      onClick={() => {
                        setBroadcastChannel(tpl.channel)
                        setBroadcastTemplateId(tpl.id)
                        setShowBroadcastModal(true)
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'transparent',
                        color: 'var(--color-foreground)',
                        fontSize: 12,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                      title="Quick Send Broadcast"
                    >
                      <Send size={12} /> Send
                    </button>
                    {customTemplates.some(ct => ct.id === tpl.id) && (
                      <button
                        onClick={() => {
                          if (confirm(`Delete template "${tpl.name}"?`)) {
                            deleteTemplateMutation.mutate(tpl.id)
                          }
                        }}
                        style={{
                          padding: '4px 6px',
                          borderRadius: 4,
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          background: 'transparent',
                          color: '#EF4444',
                          fontSize: 12,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                        }}
                        title="Delete template"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MODAL: CREATE / EDIT COMMUNICATION TEMPLATE */}
      {showTemplateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              width: '100%',
              maxWidth: 1080,
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: 24,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(234, 179, 8, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EAB308' }}>
                  <MessageSquare size={18} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {editingTemplate ? 'Edit Communication Template' : 'Create Communication Template'}
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Unified template format for WhatsApp notifications, DLT SMS alerts, and promotional broadcasts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 20, padding: 4 }}
              >
                ✕
              </button>
            </div>

            {/* Quick Load Pre-built Template Preset */}
            <div
              style={{
                background: 'color-mix(in srgb, #EAB308 8%, var(--color-background))',
                border: '1px solid rgba(234, 179, 8, 0.25)',
                borderRadius: 8,
                padding: '12px 16px',
                marginBottom: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#EAB308" />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    ⚡ Load from Pre-built Jewellery Templates
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                    Auto-populate high-converting festival offers, birthday gifts, daily gold rates, and invoice receipts
                  </div>
                </div>
              </div>

              <select
                data-testid="template-preset-select"
                value={selectedPresetId}
                onChange={e => handleSelectPreset(e.target.value)}
                style={{
                  ...fieldStyle,
                  width: 'auto',
                  minWidth: 280,
                  borderColor: 'rgba(234, 179, 8, 0.4)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <option value="">✨ Choose a Pre-built Template Preset...</option>
                {TEMPLATE_PRESETS.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                saveTemplateMutation.mutate()
              }}
            >
              {/* Two-Column Editor & Live Phone Simulator Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24, alignItems: 'start' }}>
                {/* LEFT COLUMN: Template Form Fields */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Broadcast Channel * Selection Cards */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'block', marginBottom: 8 }}>
                      Broadcast Channel *
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                      {/* WhatsApp Card */}
                      <button
                        type="button"
                        data-testid="channel-whatsapp-btn"
                        onClick={() => setTplChannel('WHATSAPP')}
                        style={{
                          padding: '12px 10px',
                          borderRadius: 8,
                          border: `2px solid ${tplChannel === 'WHATSAPP' ? '#25D366' : 'var(--color-border)'}`,
                          background: tplChannel === 'WHATSAPP' ? 'rgba(37, 211, 102, 0.12)' : 'var(--color-background)',
                          color: tplChannel === 'WHATSAPP' ? '#25D366' : 'var(--color-foreground)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                          <Smartphone size={16} /> WhatsApp
                        </div>
                        <span style={{ fontSize: 10.5, color: tplChannel === 'WHATSAPP' ? '#25D366' : 'var(--color-muted-foreground)', textAlign: 'center' }}>
                          Rich media & buttons
                        </span>
                      </button>

                      {/* SMS (DLT) Card */}
                      <button
                        type="button"
                        data-testid="channel-sms-btn"
                        onClick={() => setTplChannel('SMS')}
                        style={{
                          padding: '12px 10px',
                          borderRadius: 8,
                          border: `2px solid ${tplChannel === 'SMS' ? '#3B82F6' : 'var(--color-border)'}`,
                          background: tplChannel === 'SMS' ? 'rgba(59, 130, 246, 0.12)' : 'var(--color-background)',
                          color: tplChannel === 'SMS' ? '#3B82F6' : 'var(--color-foreground)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                          <MessageSquare size={16} /> SMS (DLT)
                        </div>
                        <span style={{ fontSize: 10.5, color: tplChannel === 'SMS' ? '#3B82F6' : 'var(--color-muted-foreground)', textAlign: 'center' }}>
                          TRAI DLT compliant
                        </span>
                      </button>

                      {/* Email Card */}
                      <button
                        type="button"
                        data-testid="channel-email-btn"
                        onClick={() => setTplChannel('EMAIL')}
                        style={{
                          padding: '12px 10px',
                          borderRadius: 8,
                          border: `2px solid ${tplChannel === 'EMAIL' ? '#EAB308' : 'var(--color-border)'}`,
                          background: tplChannel === 'EMAIL' ? 'rgba(234, 179, 8, 0.12)' : 'var(--color-background)',
                          color: tplChannel === 'EMAIL' ? '#EAB308' : 'var(--color-foreground)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                          <Mail size={16} /> Email
                        </div>
                        <span style={{ fontSize: 10.5, color: tplChannel === 'EMAIL' ? '#EAB308' : 'var(--color-muted-foreground)', textAlign: 'center' }}>
                          Subject & newsletter
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Template Name */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                      Template Name *
                    </label>
                    <input
                      data-testid="template-name-input"
                      value={tplName}
                      onChange={e => setTplName(e.target.value)}
                      placeholder="e.g. Diwali Dhanteras VIP Festive Invite"
                      required
                      style={fieldStyle}
                    />
                  </div>

                  {/* Email Subject Line (When Channel === 'EMAIL') */}
                  {tplChannel === 'EMAIL' && (
                    <div style={{ background: 'var(--color-background)', border: '1px solid rgba(234, 179, 8, 0.3)', borderRadius: 8, padding: 12 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#EAB308', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <Mail size={14} /> Email Subject Line *
                      </label>
                      <input
                        data-testid="template-subject-input"
                        value={tplSubject}
                        onChange={e => setTplSubject(e.target.value)}
                        placeholder="e.g. 👑 Exclusive VIP Invitation: Handcrafted Heritage & Bridal Preview"
                        required={tplChannel === 'EMAIL'}
                        style={fieldStyle}
                      />
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4, display: 'block' }}>
                        Dynamic placeholders like <code>{`{customer_name}`}</code> and emojis are supported.
                      </span>
                    </div>
                  )}

                  {/* TRAI DLT Template ID (When Channel === 'SMS') */}
                  {tplChannel === 'SMS' && (
                    <div style={{ background: 'var(--color-background)', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: 8, padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#3B82F6', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Tag size={14} /> TRAI DLT Template ID (Telecom Mandate) *
                        </label>
                        <span style={{ fontSize: 11, color: '#60A5FA', fontWeight: 600 }}>14-19 Digit Numeric ID</span>
                      </div>
                      <input
                        data-testid="template-dlt-input"
                        value={tplDltId}
                        onChange={e => setTplDltId(e.target.value)}
                        placeholder="e.g. 1407161298456001"
                        required={tplChannel === 'SMS'}
                        style={fieldStyle}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        <span>Sender Header: <strong style={{ color: 'var(--color-foreground)' }}>VK-JEWELOS</strong></span>
                        <span>Route: <strong style={{ color: 'var(--color-foreground)' }}>Airtel / Jio DLT Service</strong></span>
                      </div>
                    </div>
                  )}

                  {/* Category & Language Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                        Category *
                      </label>
                      <select
                        value={tplCategory}
                        onChange={e => setTplCategory(e.target.value as any)}
                        style={fieldStyle}
                      >
                        <option value="FESTIVAL">Festival Campaign</option>
                        <option value="BIRTHDAY">Birthday Greeting</option>
                        <option value="ANNIVERSARY">Anniversary Wish</option>
                        <option value="INVOICE">Invoice &amp; Points Alert</option>
                        <option value="PAYMENT_REMINDER">Payment Due Reminder</option>
                        <option value="LOYALTY">Loyalty Program Update</option>
                        <option value="GENERAL">General Announcement</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                        Communication Language
                      </label>
                      <select
                        value={tplLanguage}
                        onChange={e => setTplLanguage(e.target.value)}
                        style={fieldStyle}
                      >
                        <option value="English">English</option>
                        <option value="Hindi">Hindi (हिंदी)</option>
                        <option value="Gujarati">Gujarati (ગુજરાતી)</option>
                        <option value="Tamil">Tamil (தமிழ்)</option>
                        <option value="Telugu">Telugu (తెలుగు)</option>
                        <option value="Marathi">Marathi (मराठी)</option>
                        <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                        <option value="Bengali">Bengali (বাংলা)</option>
                      </select>
                    </div>
                  </div>

                  {/* Festival Event Name (When Category === 'FESTIVAL') */}
                  {tplCategory === 'FESTIVAL' && (
                    <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                        Festival Event Name
                      </label>
                      <input
                        value={tplFestival}
                        onChange={e => setTplFestival(e.target.value)}
                        placeholder="e.g. DIWALI, DHANTERAS, AKSHAYA_TRITIYA"
                        style={fieldStyle}
                      />
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        {['DIWALI', 'DHANTERAS', 'AKSHAYA_TRITIYA', 'WEDDING_SEASON', 'EID', 'PONGAL', 'NEW_YEAR'].map(f => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTplFestival(f)}
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              border: `1px solid ${tplFestival === f ? '#EAB308' : 'var(--color-border)'}`,
                              background: tplFestival === f ? 'rgba(234, 179, 8, 0.15)' : 'var(--color-card)',
                              color: tplFestival === f ? '#EAB308' : 'var(--color-muted-foreground)',
                              fontSize: 11,
                              cursor: 'pointer',
                              fontWeight: 500,
                            }}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Header & Rich Media Option (Only for WhatsApp) */}
                  {tplChannel === 'WHATSAPP' && (
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 6 }}>
                        Header &amp; Rich Media (WhatsApp &amp; Multimedia)
                      </label>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                        {[
                          { id: 'NONE', label: 'None (Text Only)' },
                          { id: 'TEXT', label: 'Bold Text' },
                          { id: 'IMAGE', label: 'Image Poster' },
                          { id: 'DOCUMENT', label: 'PDF Catalog' },
                        ].map(h => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setTplHeaderType(h.id as any)}
                            style={{
                              flex: 1,
                              padding: '6px 8px',
                              borderRadius: 6,
                              border: `1px solid ${tplHeaderType === h.id ? '#EAB308' : 'var(--color-border)'}`,
                              background: tplHeaderType === h.id ? 'rgba(234, 179, 8, 0.15)' : 'var(--color-background)',
                              color: tplHeaderType === h.id ? '#EAB308' : 'var(--color-foreground)',
                              fontSize: 11.5,
                              fontWeight: tplHeaderType === h.id ? 600 : 500,
                              cursor: 'pointer',
                              transition: 'all 0.15s',
                            }}
                          >
                            {h.label}
                          </button>
                        ))}
                      </div>

                      {tplHeaderType === 'TEXT' && (
                        <input
                          value={tplHeaderText}
                          onChange={e => setTplHeaderText(e.target.value)}
                          placeholder="e.g. 🪔 Shubh Deepavali Exclusive Offer"
                          style={fieldStyle}
                        />
                      )}

                      {tplHeaderType === 'IMAGE' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <input
                            value={tplHeaderMediaUrl}
                            onChange={e => setTplHeaderMediaUrl(e.target.value)}
                            placeholder="e.g. https://jewelos.in/assets/festive-poster.jpg"
                            style={fieldStyle}
                          />
                          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            High-resolution JPEG/PNG promotional jewellery image link.
                          </span>
                        </div>
                      )}

                      {tplHeaderType === 'DOCUMENT' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <input
                            value={tplHeaderMediaUrl}
                            onChange={e => setTplHeaderMediaUrl(e.target.value)}
                            placeholder="e.g. https://jewelos.in/catalogs/festive-collection.pdf"
                            style={fieldStyle}
                          />
                          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            Downloadable PDF catalog or jewellery certificate link.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Template Message Body & Variables */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                        Template Message Body *
                      </label>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Click any variable to insert at cursor
                      </span>
                    </div>

                    {/* Variable Categories Filter Tabs */}
                    <div style={{ display: 'flex', gap: 4, marginBottom: 8, overflowX: 'auto', paddingBottom: 2 }}>
                      {[
                        { id: 'ALL', label: 'All (28)' },
                        { id: 'RATES', label: 'Gold Rates' },
                        { id: 'CUSTOMER', label: 'Customer & Store' },
                        { id: 'LOYALTY', label: 'Loyalty & Offers' },
                        { id: 'BILLING', label: 'Billing & POS' },
                        { id: 'ORDERS', label: 'Orders & Chits' },
                      ].map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedVarCategory(c.id as any)}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            border: `1px solid ${selectedVarCategory === c.id ? '#EAB308' : 'var(--color-border)'}`,
                            background: selectedVarCategory === c.id ? '#EAB308' : 'var(--color-background)',
                            color: selectedVarCategory === c.id ? '#000' : 'var(--color-muted-foreground)',
                            fontSize: 11,
                            fontWeight: selectedVarCategory === c.id ? 700 : 500,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>

                    {/* Dynamic Variable Chips */}
                    <div
                      style={{
                        display: 'flex',
                        gap: 5,
                        flexWrap: 'wrap',
                        marginBottom: 10,
                        maxHeight: 110,
                        overflowY: 'auto',
                        padding: 6,
                        background: 'var(--color-background)',
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      {filteredVariables.map(v => (
                        <button
                          key={v.code}
                          type="button"
                          onClick={() => insertVariable(v.code)}
                          title={`Insert {${v.code}} (e.g. ${v.example})`}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            border: '1px solid rgba(234, 179, 8, 0.35)',
                            background: 'rgba(234, 179, 8, 0.08)',
                            color: 'var(--color-foreground)',
                            fontSize: 11,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            transition: 'all 0.15s',
                          }}
                        >
                          <Plus size={10} color="#EAB308" />
                          <span style={{ fontWeight: 600, color: '#EAB308' }}>{`{${v.code}}`}</span>
                          <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>({v.label})</span>
                        </button>
                      ))}
                    </div>

                    <textarea
                      ref={textareaRef}
                      value={tplBody}
                      onChange={e => setTplBody(e.target.value)}
                      rows={8}
                      required
                      style={{
                        ...fieldStyle,
                        minHeight: 160,
                        resize: 'vertical',
                        fontFamily: 'monospace, inherit',
                        fontSize: 12.5,
                        lineHeight: 1.5,
                      }}
                      placeholder={
                        tplChannel === 'SMS'
                          ? 'Dear {customer_name}, your custom jewellery order #{order_no} is ready for pickup...'
                          : tplChannel === 'EMAIL'
                          ? 'Dear {customer_name},\n\nWe are delighted to invite you to our exclusive jewellery exhibition...'
                          : 'Dear {customer_name},\n\nOn this joyous festival of lights...'
                      }
                    />

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, fontSize: 11 }}>
                      <span style={{ color: tplChannel === 'SMS' ? '#3B82F6' : 'var(--color-muted-foreground)', fontWeight: tplChannel === 'SMS' ? 600 : 400 }}>
                        {tplChannel === 'SMS'
                          ? `DLT SMS Segments: ${tplBody.length} chars • ${Math.ceil(tplBody.length / 160) || 1} SMS Credit(s) (160 chars/credit) • GSM 7-bit`
                          : `Tip: Format text with *bold*, _italic_, ~strike~ • ${tplBody.length} characters`}
                      </span>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>
                        {extractedVariables.length} variable tag{extractedVariables.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  {/* Interactive Action / CTA Buttons (WhatsApp Only) */}
                  {tplChannel === 'WHATSAPP' && (
                    <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 8 }}>
                        <Smartphone size={14} color="#EAB308" />
                        <span>Interactive WhatsApp Call-To-Action (CTA) Buttons</span>
                      </div>

                      {/* Button 1 */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.5fr 2fr', gap: 8, marginBottom: 8 }}>
                        <select
                          value={tplBtn1Type}
                          onChange={e => setTplBtn1Type(e.target.value as any)}
                          style={fieldStyle}
                        >
                          <option value="NONE">Button 1: None</option>
                          <option value="URL">🌐 Open Website / Catalog</option>
                          <option value="PHONE">📞 Call Showroom</option>
                          <option value="QUICK_REPLY">💬 Quick Reply Text</option>
                        </select>
                        <input
                          value={tplBtn1Label}
                          onChange={e => setTplBtn1Label(e.target.value)}
                          placeholder="Button 1 Label (e.g. View Catalog)"
                          disabled={tplBtn1Type === 'NONE'}
                          style={fieldStyle}
                        />
                        <input
                          value={tplBtn1Value}
                          onChange={e => setTplBtn1Value(e.target.value)}
                          placeholder={tplBtn1Type === 'PHONE' ? '+919999999999' : 'https://jewelos.in/...'}
                          disabled={tplBtn1Type === 'NONE'}
                          style={fieldStyle}
                        />
                      </div>

                      {/* Button 2 */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.5fr 2fr', gap: 8 }}>
                        <select
                          value={tplBtn2Type}
                          onChange={e => setTplBtn2Type(e.target.value as any)}
                          style={fieldStyle}
                        >
                          <option value="NONE">Button 2: None</option>
                          <option value="URL">🌐 Open Website / Catalog</option>
                          <option value="PHONE">📞 Call Showroom</option>
                          <option value="QUICK_REPLY">💬 Quick Reply Text</option>
                        </select>
                        <input
                          value={tplBtn2Label}
                          onChange={e => setTplBtn2Label(e.target.value)}
                          placeholder="Button 2 Label (e.g. Call Showroom)"
                          disabled={tplBtn2Type === 'NONE'}
                          style={fieldStyle}
                        />
                        <input
                          value={tplBtn2Value}
                          onChange={e => setTplBtn2Value(e.target.value)}
                          placeholder={tplBtn2Type === 'PHONE' ? '+919999999999' : 'https://jewelos.in/...'}
                          disabled={tplBtn2Type === 'NONE'}
                          style={fieldStyle}
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer Text (WhatsApp Only) */}
                  {tplChannel === 'WHATSAPP' && (
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                        Footer Text / Legal Disclaimer (Optional)
                      </label>
                      <input
                        value={tplFooter}
                        onChange={e => setTplFooter(e.target.value)}
                        placeholder="e.g. JewelOS Certified Pure Gold (BIS 916) • Reply STOP to unsubscribe"
                        style={fieldStyle}
                      />
                    </div>
                  )}

                  {/* Advanced Regulatory Compliance (DLT Mandate / WhatsApp Meta Name) */}
                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedCompliance(!showAdvancedCompliance)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-muted-foreground)',
                        fontSize: 12,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: 0,
                      }}
                    >
                      {showAdvancedCompliance ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      <span>Advanced Telecom &amp; WhatsApp Compliance</span>
                    </button>

                    {showAdvancedCompliance && (
                      <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                        <div>
                          <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                            TRAI DLT Template ID (SMS)
                          </label>
                          <input
                            value={tplDltId}
                            onChange={e => setTplDltId(e.target.value)}
                            placeholder="e.g. 1407161234567890123"
                            style={fieldStyle}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                            Meta WhatsApp Approved Template Name
                          </label>
                          <input
                            value={tplWhatsappName}
                            onChange={e => setTplWhatsappName(e.target.value)}
                            placeholder="e.g. festive_diwali_gold_v1"
                            style={fieldStyle}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* RIGHT COLUMN: Realistic Live Device Simulator */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      {tplChannel === 'WHATSAPP' && <Smartphone size={16} color="#25D366" />}
                      {tplChannel === 'SMS' && <MessageSquare size={16} color="#3B82F6" />}
                      {tplChannel === 'EMAIL' && <Mail size={16} color="#EAB308" />}
                      <span>
                        {tplChannel === 'WHATSAPP' && 'Live Smartphone Customer Preview (WhatsApp)'}
                        {tplChannel === 'SMS' && 'Live Mobile SMS Customer Preview (DLT)'}
                        {tplChannel === 'EMAIL' && 'Live Email Customer Newsletter Preview'}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        color: tplChannel === 'WHATSAPP' ? '#25D366' : tplChannel === 'SMS' ? '#3B82F6' : '#EAB308',
                        fontWeight: 600,
                        background:
                          tplChannel === 'WHATSAPP'
                            ? 'rgba(37, 211, 102, 0.12)'
                            : tplChannel === 'SMS'
                            ? 'rgba(59, 130, 246, 0.12)'
                            : 'rgba(234, 179, 8, 0.12)',
                        padding: '2px 8px',
                        borderRadius: 4,
                      }}
                    >
                      Real-time Variable Preview
                    </span>
                  </div>

                  {/* Device Chassis */}
                  <div
                    style={{
                      background: '#0B141A',
                      borderRadius: 20,
                      border: '8px solid #1E293B',
                      boxShadow: '0 20px 35px rgba(0,0,0,0.4)',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {/* Phone Top Notch & Status Bar */}
                    <div style={{ height: 26, background: '#0B141A', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 14px', fontSize: 10, color: '#94A3B8' }}>
                      <span>11:42</span>
                      <div style={{ width: 44, height: 4, background: '#334155', borderRadius: 2 }} />
                      <div style={{ display: 'flex', gap: 4 }}>
                        <span>5G</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* --- WHATSAPP SIMULATOR --- */}
                    {tplChannel === 'WHATSAPP' && (
                      <>
                        <div style={{ background: '#1F2C34', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid #2A3942' }}>
                          <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#EAB308', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: 700, fontSize: 13 }}>
                            💎
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#E9EDEF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {activeBranch?.name || 'JewelOS Jewellers'}
                              </span>
                              <CheckCircle2 size={13} color="#25D366" fill="#25D366" />
                            </div>
                            <span style={{ fontSize: 10.5, color: '#8696A0' }}>Official Business Account • Online</span>
                          </div>
                        </div>

                        <div
                          style={{
                            padding: 14,
                            minHeight: 340,
                            background: 'radial-gradient(circle, rgba(17,27,33,1) 0%, rgba(11,20,26,1) 100%)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'flex-start',
                          }}
                        >
                          <div style={{ alignSelf: 'center', background: '#182229', color: '#8696A0', padding: '2px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600, marginBottom: 12 }}>
                            TODAY
                          </div>

                          <div
                            style={{
                              background: '#005C4B',
                              borderRadius: '8px 8px 8px 2px',
                              padding: 10,
                              maxWidth: '96%',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            {tplHeaderType === 'TEXT' && tplHeaderText && (
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#F7F8FA', borderBottom: '1px solid rgba(255,255,255,0.15)', paddingBottom: 6 }}>
                                {tplHeaderText}
                              </div>
                            )}

                            {tplHeaderType === 'IMAGE' && (
                              <div style={{ background: '#025141', borderRadius: 6, height: 120, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#8696A0', border: '1px dashed rgba(255,255,255,0.2)' }}>
                                <ImageIcon size={26} color="#25D366" />
                                <span style={{ fontSize: 11, color: '#E9EDEF', marginTop: 4 }}>Festive Jewellery Poster</span>
                                <span style={{ fontSize: 9.5, color: '#8696A0' }}>High Resolution Image</span>
                              </div>
                            )}

                            {tplHeaderType === 'DOCUMENT' && (
                              <div style={{ background: '#025141', borderRadius: 6, padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid rgba(255,255,255,0.15)' }}>
                                <FileText size={20} color="#EF4444" />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontSize: 11.5, fontWeight: 600, color: '#E9EDEF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    Jewellery_Catalogue.pdf
                                  </div>
                                  <span style={{ fontSize: 10, color: '#8696A0' }}>PDF Document • 2.4 MB</span>
                                </div>
                              </div>
                            )}

                            <div
                              style={{
                                fontSize: 12.5,
                                color: '#E9EDEF',
                                lineHeight: 1.5,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                              }}
                            >
                              {renderPreviewText(tplBody || 'Your template message will appear here...')}
                            </div>

                            {tplFooter && (
                              <div style={{ fontSize: 10, color: '#8696A0', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 4 }}>
                                {tplFooter}
                              </div>
                            )}

                            <div style={{ alignSelf: 'flex-end', display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#8696A0' }}>
                              <span>11:42 AM</span>
                              <CheckCheck size={13} color="#53BDEB" />
                            </div>
                          </div>

                          {(tplBtn1Type !== 'NONE' || tplBtn2Type !== 'NONE') && (
                            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4, maxWidth: '96%' }}>
                              {tplBtn1Type !== 'NONE' && (
                                <div
                                  style={{
                                    background: '#1F2C34',
                                    borderRadius: 6,
                                    padding: '8px 12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    color: '#53BDEB',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                                  }}
                                >
                                  {tplBtn1Type === 'PHONE' ? <Phone size={13} /> : <ExternalLink size={13} />}
                                  <span>{tplBtn1Label || 'Action Button 1'}</span>
                                </div>
                              )}

                              {tplBtn2Type !== 'NONE' && (
                                <div
                                  style={{
                                    background: '#1F2C34',
                                    borderRadius: 6,
                                    padding: '8px 12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    color: '#53BDEB',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                                  }}
                                >
                                  {tplBtn2Type === 'PHONE' ? <Phone size={13} /> : <ExternalLink size={13} />}
                                  <span>{tplBtn2Label || 'Action Button 2'}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {/* --- SMS (DLT) SIMULATOR --- */}
                    {tplChannel === 'SMS' && (
                      <>
                        <div style={{ background: '#1E293B', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid #334155' }}>
                          <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#3B82F6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontWeight: 700, fontSize: 13 }}>
                            💬
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#F8FAFC' }}>
                                VK-JEWELOS
                              </span>
                              <CheckCircle2 size={13} color="#3B82F6" fill="#3B82F6" />
                            </div>
                            <span style={{ fontSize: 10.5, color: '#94A3B8' }}>TRAI DLT Verified Telecom Route</span>
                          </div>
                        </div>

                        <div
                          style={{
                            padding: 14,
                            minHeight: 340,
                            background: '#0F172A',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'flex-start',
                          }}
                        >
                          <div style={{ alignSelf: 'center', background: '#1E293B', color: '#94A3B8', padding: '2px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600, marginBottom: 12 }}>
                            TODAY • SMS
                          </div>

                          <div
                            style={{
                              background: '#1E293B',
                              border: '1px solid #334155',
                              borderRadius: '12px 12px 12px 2px',
                              padding: 12,
                              maxWidth: '96%',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div
                              style={{
                                fontSize: 12.5,
                                color: '#F8FAFC',
                                lineHeight: 1.5,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                              }}
                            >
                              {renderPreviewText(tplBody || 'Your SMS text will appear here...')}
                            </div>

                            <div style={{ alignSelf: 'flex-end', display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#64748B' }}>
                              <span>11:42 AM</span>
                              <span>•</span>
                              <span>Airtel / Jio DLT</span>
                            </div>
                          </div>

                          {tplDltId && (
                            <div style={{ marginTop: 14, background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: 6, padding: '6px 10px', fontSize: 10.5, color: '#60A5FA', display: 'flex', justifyContent: 'space-between' }}>
                              <span>DLT Template ID:</span>
                              <strong style={{ fontFamily: 'monospace' }}>{tplDltId}</strong>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {/* --- EMAIL NEWSLETTER SIMULATOR --- */}
                    {tplChannel === 'EMAIL' && (
                      <>
                        <div style={{ background: '#1E293B', padding: '10px 14px', borderBottom: '1px solid #334155' }}>
                          <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 2 }}>
                            <strong style={{ color: '#F1F5F9' }}>From:</strong> {activeBranch?.name || 'JewelOS Jewellers'} &lt;contact@jewelos.in&gt;
                          </div>
                          <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 2 }}>
                            <strong style={{ color: '#F1F5F9' }}>To:</strong> Priya Sharma &lt;priya.sharma@example.com&gt;
                          </div>
                          <div style={{ fontSize: 12, color: '#EAB308', fontWeight: 600, marginTop: 4, borderTop: '1px solid #334155', paddingTop: 4 }}>
                            <strong>Subject:</strong> {renderPreviewText(tplSubject || 'Enter Email Subject Line...')}
                          </div>
                        </div>

                        <div
                          style={{
                            padding: 12,
                            minHeight: 340,
                            background: '#0F172A',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              background: '#1E293B',
                              border: '1px solid #334155',
                              borderRadius: 8,
                              padding: 14,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 10,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #334155', paddingBottom: 8 }}>
                              <div style={{ width: 28, height: 28, borderRadius: 6, background: '#EAB308', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: '#000', fontSize: 13 }}>
                                💎
                              </div>
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#F1F5F9' }}>{activeBranch?.name || 'JewelOS Fine Jewellery'}</div>
                                <div style={{ fontSize: 10, color: '#94A3B8' }}>BIS 916 Hallmark Certified Jewellery</div>
                              </div>
                            </div>

                            <div
                              style={{
                                fontSize: 12.5,
                                color: '#E2E8F0',
                                lineHeight: 1.6,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                              }}
                            >
                              {renderPreviewText(tplBody || 'Your email newsletter body will appear here...')}
                            </div>

                            <div style={{ marginTop: 8, textAlign: 'center' }}>
                              <button
                                type="button"
                                style={{
                                  background: '#EAB308',
                                  color: '#000',
                                  border: 'none',
                                  borderRadius: 6,
                                  padding: '8px 16px',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: 'default',
                                }}
                              >
                                View Festive Catalog ➔
                              </button>
                            </div>

                            <div style={{ fontSize: 10, color: '#64748B', borderTop: '1px solid #334155', paddingTop: 8, textAlign: 'center' }}>
                              JewelOS Jewellers • BIS Hallmarked 22K/18K Jewellery • You received this VIP bulletin as a valued patron.
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Template Metrics & Detected Variables Summary */}
                  <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 6 }}>
                      Template Statistics &amp; Variable Health
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
                      <div style={{ background: 'var(--color-card)', padding: '6px 8px', borderRadius: 4, textAlign: 'center' }}>
                        <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>CHARACTERS</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#EAB308' }}>{tplBody.length}</div>
                      </div>
                      <div style={{ background: 'var(--color-card)', padding: '6px 8px', borderRadius: 4, textAlign: 'center' }}>
                        <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>WORDS</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                          {tplBody.trim() ? tplBody.trim().split(/\s+/).length : 0}
                        </div>
                      </div>
                      <div style={{ background: 'var(--color-card)', padding: '6px 8px', borderRadius: 4, textAlign: 'center' }}>
                        <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>VARIABLES</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#25D366' }}>{extractedVariables.length}</div>
                      </div>
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                      <span>Detected Tags:</span>
                      {extractedVariables.length > 0 ? (
                        extractedVariables.map((v, i) => (
                          <span key={i} style={{ padding: '1px 5px', borderRadius: 3, background: 'rgba(234, 179, 8, 0.15)', color: '#EAB308', fontSize: 10.5, fontWeight: 600 }}>
                            {`{${v}}`}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontStyle: 'italic' }}>None (static message)</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20, borderTop: '1px solid var(--color-border)', paddingTop: 16 }}>
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  style={{
                    padding: '8px 18px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'transparent',
                    color: 'var(--color-foreground)',
                    cursor: 'pointer',
                    fontSize: 13,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveTemplateMutation.isPending}
                  style={{
                    padding: '8px 24px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#EAB308',
                    color: '#000',
                    fontWeight: 700,
                    cursor: saveTemplateMutation.isPending ? 'not-allowed' : 'pointer',
                    fontSize: 13,
                  }}
                >
                  {saveTemplateMutation.isPending ? 'Saving Template...' : editingTemplate ? 'Update Template' : 'Create Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SEND INSTANT BROADCAST */}
      {showBroadcastModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 10,
              width: '100%',
              maxWidth: 580,
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: 24,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Send size={18} color="#EAB308" />
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  Send Instant Broadcast
                </h2>
              </div>
              <button
                onClick={() => setShowBroadcastModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="broadcast-channel-select" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                    Broadcast Channel *
                  </label>
                  <select
                    id="broadcast-channel-select"
                    value={broadcastChannel}
                    onChange={e => {
                      const newCh = e.target.value as any
                      setBroadcastChannel(newCh)
                      const tpls = allTemplates.filter(t => t.channel === newCh && t.status !== 'INACTIVE')
                      setBroadcastTemplateId(tpls[0]?.id || '')
                    }}
                    style={fieldStyle}
                  >
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="SMS">SMS</option>
                    <option value="EMAIL">Email</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="broadcast-audience-select" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                    Audience Segment *
                  </label>
                  <select
                    id="broadcast-audience-select"
                    value={broadcastAudience}
                    onChange={e => handleAudienceChange(e.target.value as any)}
                    style={fieldStyle}
                  >
                    <optgroup label="⚡ Automated Customer Journey Triggers">
                      <option value="BIRTHDAY_TODAY">🎂 Birthday Greetings (Birthday Today)</option>
                      <option value="ANNIVERSARY_TODAY">💍 Anniversary Wishes (Anniversary Today)</option>
                      <option value="INVOICE_RECENT">🧾 Invoice Receipt &amp; Points (Past 7 Days Invoices)</option>
                      <option value="PAYMENT_DUE">⏳ Payment Due Reminder (Pending Balance Dues)</option>
                    </optgroup>
                    <optgroup label="👥 Customer Segments">
                      <option value="ALL">All Active Customers</option>
                      <option value="VIP">VIP Tier Customers (Gold &amp; Platinum)</option>
                      <option value="HIGH_SPENDERS">High Spenders (&gt; ₹2 Lakhs)</option>
                      <option value="INACTIVE">Inactive Customers (&gt; 90 Days)</option>
                    </optgroup>
                  </select>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label htmlFor="broadcast-template-select" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    Choose Pre-Approved Template *
                  </label>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Broadcast must be sent using an approved template
                  </span>
                </div>
                {availableTemplates.length > 0 ? (
                  <select
                    id="broadcast-template-select"
                    value={selectedBroadcastTemplate?.id || ''}
                    onChange={e => setBroadcastTemplateId(e.target.value)}
                    style={fieldStyle}
                    required
                  >
                    {availableTemplates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} [{t.category}]
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 6,
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      fontSize: 12.5,
                      color: '#EF4444',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>No active {broadcastChannel} templates found. Please create a template first.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBroadcastModal(false)
                        openNewTemplate(broadcastChannel)
                      }}
                      style={{
                        background: '#EAB308',
                        color: '#000',
                        border: 'none',
                        borderRadius: 4,
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      + Create Template
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    Template Message Preview
                  </label>
                  {selectedBroadcastTemplate && (
                    <span style={{ fontSize: 11, color: '#10B981', fontWeight: 600 }}>
                      ✓ Pre-Approved Template Content
                    </span>
                  )}
                </div>

                {selectedBroadcastTemplate ? (
                  <div
                    style={{
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                      <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                        {selectedBroadcastTemplate.name}
                      </span>
                      <span style={{ color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontSize: 11 }}>
                        Category: <strong>{selectedBroadcastTemplate.category}</strong>
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: 12.5,
                        color: 'var(--color-foreground)',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.55,
                        maxHeight: 180,
                        overflowY: 'auto',
                        background: 'var(--color-card)',
                        padding: 10,
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      {selectedBroadcastTemplate.body}
                    </div>

                    {selectedBroadcastTemplate.variables && selectedBroadcastTemplate.variables.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Variables:</span>
                        {selectedBroadcastTemplate.variables.map(v => (
                          <span
                            key={v}
                            style={{
                              fontSize: 10.5,
                              background: 'rgba(234, 179, 8, 0.15)',
                              color: '#EAB308',
                              padding: '1px 6px',
                              borderRadius: 4,
                              fontFamily: 'monospace',
                            }}
                          >
                            {`{${v}}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ padding: 18, border: '1px dashed var(--color-border)', borderRadius: 8, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                    Select an approved template above to view message preview.
                  </div>
                )}
              </div>

              <div
                style={{
                  background: 'rgba(234, 179, 8, 0.08)',
                  border: '1px solid rgba(234, 179, 8, 0.25)',
                  borderRadius: 6,
                  padding: 12,
                  fontSize: 12,
                  color: 'var(--color-foreground)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <span>⚠️</span>
                <div>
                  <strong>Live vs Simulation Dispatch:</strong> If live SMS/WhatsApp provider credentials are configured, messages will be delivered directly to customer handsets. Otherwise, dispatches safely queue in simulation mode.
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowBroadcastModal(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'transparent',
                    color: 'var(--color-foreground)',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={broadcastMutation.isPending || !selectedBroadcastTemplate}
                  onClick={() => {
                    if (!companyId) {
                      toast.error('Select a company first')
                      return
                    }
                    if (!selectedBroadcastTemplate) {
                      toast.error('Please select an approved template first')
                      return
                    }
                    broadcastMutation.mutate({
                      companyId,
                      branchId: branchId || undefined,
                      channel: broadcastChannel,
                      audienceFilter: broadcastAudience,
                      templateId: selectedBroadcastTemplate.id,
                      customMessage: selectedBroadcastTemplate.body,
                    })
                  }}
                  style={{
                    padding: '8px 20px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#EAB308',
                    color: '#000',
                    fontWeight: 600,
                    cursor: broadcastMutation.isPending || !selectedBroadcastTemplate ? 'not-allowed' : 'pointer',
                    opacity: broadcastMutation.isPending || !selectedBroadcastTemplate ? 0.6 : 1,
                  }}
                >
                  {broadcastMutation.isPending ? 'Dispatching...' : 'Dispatch Broadcast'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Configure Automated Journey Trigger Modal */}
      {showConfigureTriggerModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
          onClick={() => setShowConfigureTriggerModal(false)}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 10,
              width: '100%',
              maxWidth: 620,
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '16px 20px',
                borderBottom: '1px solid var(--color-border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Zap size={18} color="#EAB308" />
                <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: 'var(--color-foreground)' }}>
                  {editingTrigger ? 'Configure Automated Journey Trigger' : 'Add Automated Customer Journey Trigger'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigureTriggerModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-muted-foreground)',
                  padding: 4,
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveTrigger} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                  Trigger Name *
                </label>
                <input
                  type="text"
                  required
                  value={cfgName}
                  onChange={e => setCfgName(e.target.value)}
                  placeholder="e.g. Birthday Greetings or Custom Order Pickup Alert"
                  style={fieldStyle}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                  Description / Purpose
                </label>
                <textarea
                  value={cfgDescription}
                  onChange={e => setCfgDescription(e.target.value)}
                  placeholder="Explain when and why this message trigger is sent to customers..."
                  rows={2}
                  style={{ ...fieldStyle, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Trigger Event / Audience *
                  </label>
                  <select
                    value={cfgAudience}
                    onChange={e => setCfgAudience(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="BIRTHDAY_TODAY">Customer Birthday (Today)</option>
                    <option value="ANNIVERSARY_TODAY">Wedding Anniversary (Today)</option>
                    <option value="INVOICE_RECENT">POS Invoice Bill Generated</option>
                    <option value="PAYMENT_DUE">Payment Balance Due (2 Days Prior)</option>
                    <option value="ALL">All Active Customers (Broadcast / Daily Bulletin)</option>
                    <option value="VIP">VIP Tier Loyalty Customers</option>
                    <option value="HIGH_SPENDERS">High-Spender Jewelry Customers</option>
                    <option value="INACTIVE">Dormant / Inactive Re-engagement</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Delivery Channel *
                  </label>
                  <select
                    value={cfgChannel}
                    onChange={e => setCfgChannel(e.target.value as any)}
                    style={fieldStyle}
                  >
                    <option value="WHATSAPP">WhatsApp Business</option>
                    <option value="SMS">DLT SMS Gateway</option>
                    <option value="EMAIL">SMTP Email</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Schedule &amp; Automation Timing *
                  </label>
                  <input
                    type="text"
                    value={cfgScheduleTime}
                    onChange={e => setCfgScheduleTime(e.target.value)}
                    placeholder="e.g. 09:00 AM Daily or Real-time on POS Billing"
                    style={fieldStyle}
                  />
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {['09:00 AM Daily', '09:30 AM Daily', '10:00 AM (2 Days Prior)', '10:30 AM Daily', 'Real-time on POS Billing'].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCfgScheduleTime(preset)}
                        style={{
                          fontSize: 10.5,
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid var(--color-border)',
                          color: 'var(--color-muted-foreground)',
                          cursor: 'pointer',
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Linked Pre-Approved Template
                  </label>
                  <select
                    value={cfgTemplateId}
                    onChange={e => setCfgTemplateId(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="">Default System Template</option>
                    {allTemplates
                      .filter(t => !cfgChannel || t.channel === cfgChannel)
                      .map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} [{t.channel}]
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Promotional Voucher Discount (Optional)
                  </label>
                  <input
                    type="text"
                    value={cfgVoucherDiscount}
                    onChange={e => setCfgVoucherDiscount(e.target.value)}
                    placeholder="e.g. ₹1,000 OFF or 25% OFF Making Charges"
                    style={fieldStyle}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-foreground)' }}>
                    Voucher Promo Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={cfgVoucherCode}
                    onChange={e => setCfgVoucherCode(e.target.value.toUpperCase())}
                    placeholder="e.g. BDAY1000 or ANNIV25"
                    style={fieldStyle}
                  />
                </div>
              </div>

              {/* Status Toggle in Form */}
              <div
                style={{
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                    Automated Trigger Active
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                    When enabled, the JewelOS automation worker delivers notifications automatically.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={cfgEnabled}
                  onChange={e => setCfgEnabled(e.target.checked)}
                  style={{ width: 18, height: 18, cursor: 'pointer', accentColor: '#EAB308' }}
                />
              </div>

              {/* Footer Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowConfigureTriggerModal(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'transparent',
                    color: 'var(--color-foreground)',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '8px 20px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#EAB308',
                    color: '#000',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {editingTrigger ? 'Save Trigger Changes' : 'Create Journey Trigger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
