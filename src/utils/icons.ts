import {
  // Personas
  User,
  UserCheck,
  UserPlus,
  Smile,
  Meh,
  Frown,
  Ghost,
  Skull,
  Baby,
  Cat,
  Dog,
  Heart,
  Star,
  Zap,
  Crown,
  // Categorías
  ShoppingCart,
  Home,
  Car,
  Utensils,
  Coffee,
  Beer,
  Tv,
  Smartphone,
  Wifi,
  Gift,
  Briefcase,
  Plane,
  Hammer,
  Stethoscope,
  GraduationCap,
  // Métodos de Pago
  CreditCard,
  Banknote,
  Wallet,
  QrCode,
  // Extras (usados por las categorías por defecto)
  Laptop,
  Tag,
  PlusCircle,
  PiggyBank,
} from 'lucide-vue-next'

import type { Component } from 'vue'

// Mapa: Nombre (String) -> Componente
export const ICONOS_DISPONIBLES: Record<string, Component> = {
  // Personas
  user: User,
  'user-check': UserCheck,
  'user-plus': UserPlus,
  smile: Smile,
  meh: Meh,
  frown: Frown,
  ghost: Ghost,
  skull: Skull,
  baby: Baby,
  cat: Cat,
  dog: Dog,
  heart: Heart,
  star: Star,
  zap: Zap,
  crown: Crown,

  // Categorías
  shopping: ShoppingCart,
  'shopping-cart': ShoppingCart,
  home: Home,
  car: Car,
  food: Utensils,
  coffee: Coffee,
  beer: Beer,
  tv: Tv,
  phone: Smartphone,
  wifi: Wifi,
  gift: Gift,
  work: Briefcase,
  briefcase: Briefcase,
  travel: Plane,
  health: Stethoscope,
  tools: Hammer,
  education: GraduationCap,
  laptop: Laptop,
  tag: Tag,
  'plus-circle': PlusCircle,

  // Pagos
  card: CreditCard,
  cash: Banknote,
  wallet: Wallet,
  qr: QrCode,

  // Ahorro
  'piggy-bank': PiggyBank,
}

// Función helper para obtener el icono
export const getIcono = (nombre: string) => {
  return ICONOS_DISPONIBLES[nombre] || User // Si no encuentra, devuelve User por defecto
}
