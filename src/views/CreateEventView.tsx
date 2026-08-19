import React, { useState } from 'react';
import { Event, TicketCategory } from '../types';
import { formatFCFA } from '../utils/formatters';
import {
  Plus,
  Trash2,
  Calendar,
  MapPin,
  Clock,
  FileText,
  Image as ImageIcon,
  Save,
  CheckCircle2,
  ArrowLeft,
  Sparkles,
  Ticket as TicketIcon,
  DollarSign,
  Users,
  Percent,
  ShieldCheck,
  Coins,
  Wallet,
  BadgeCheck,
} from 'lucide-react';

interface CreateEventViewProps {
  onEventCreated: (newEvent: Event) => void;
  onCancel: () => void;
}

const CATEGORY_PRESETS = ['Standard', 'VIP', 'VVIP', 'Table VIP (5 pers)', 'Pass Duo', 'Early Bird'];

export const CreateEventView: React.FC<CreateEventViewProps> = ({ onEventCreated, onCancel }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [time, setTime] = useState('20:00');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('Abidjan');
  const [imageUrl, setImageUrl] = useState('https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop&q=80');
  const [galleryImages, setGalleryImages] = useState<string[]>([
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800&auto=format&fit=crop&q=80',
  ]);
  const [customPhotoInput, setCustomPhotoInput] = useState('');

  // Ticket Categories state
  const [categories, setCategories] = useState<TicketCategory[]>([
    {
      id: 'cat-1',
      name: 'Standard',
      priceFCFA: 5000,
      totalQuantity: 300,
      soldQuantity: 0,
      description: 'Entrée générale',
    },
    {
      id: 'cat-2',
      name: 'VIP',
      priceFCFA: 15000,
      totalQuantity: 80,
      soldQuantity: 0,
      description: 'Accès carré VIP & cocktail de bienvenue',
    },
  ]);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Compute totals
  const totalCapacity = categories.reduce((sum, c) => sum + (Number(c.totalQuantity) || 0), 0);
  const potentialRevenue = categories.reduce(
    (sum, c) => sum + (Number(c.totalQuantity) || 0) * (Number(c.priceFCFA) || 0),
    0
  );

  const handleAddCategory = (suggestedName?: string) => {
    const newName = suggestedName || (categories.length === 0 ? 'Standard' : `Catégorie ${categories.length + 1}`);
    const defaultPrice = newName.includes('VIP') ? 20000 : newName.includes('Table') ? 100000 : 5000;
    const defaultQty = newName.includes('Table') ? 10 : newName.includes('VIP') ? 50 : 200;

    const newCat: TicketCategory = {
      id: `cat-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: newName,
      priceFCFA: defaultPrice,
      totalQuantity: defaultQty,
      soldQuantity: 0,
      description: '',
    };
    setCategories([...categories, newCat]);
  };

  const handleRemoveCategory = (id: string) => {
    if (categories.length <= 1) {
      setError("L'événement doit comporter au moins une catégorie de billet.");
      return;
    }
    setError('');
    setCategories(categories.filter((c) => c.id !== id));
  };

  const handleCategoryChange = (id: string, field: keyof TicketCategory, value: unknown) => {
    setCategories(
      categories.map((c) => {
        if (c.id === id) {
          return { ...c, [field]: value };
        }
        return c;
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError("Veuillez renseigner le nom de l'événement.");
      return;
    }
    if (!date) {
      setError('Veuillez sélectionner la date.');
      return;
    }
    if (!time) {
      setError("Veuillez sélectionner l'heure.");
      return;
    }
    if (!location.trim()) {
      setError('Veuillez indiquer le lieu de déroulement.');
      return;
    }
    if (categories.length === 0) {
      setError('Veuillez ajouter au moins une catégorie de billet.');
      return;
    }

    for (let i = 0; i < categories.length; i++) {
      const cat = categories[i];
      if (!cat.name.trim()) {
        setError(`Veuillez donner un nom à la catégorie #${i + 1}.`);
        return;
      }
      if (cat.priceFCFA < 0 || isNaN(cat.priceFCFA)) {
        setError(`Le prix de la catégorie "${cat.name}" doit être supérieur ou égal à 0 FCFA.`);
        return;
      }
      if (cat.totalQuantity <= 0 || isNaN(cat.totalQuantity)) {
        setError(`La quantité de la catégorie "${cat.name}" doit être au minimum de 1 billet.`);
        return;
      }
    }

    setIsSubmitting(true);

    const finalImageUrl = imageUrl.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop&q=80';
    const finalGallery = galleryImages.length > 0 ? galleryImages : [finalImageUrl];

    const newEvent: Event = {
      id: `EVT-${Date.now().toString().slice(-5)}`,
      organizerId: 'ORG-001',
      title: title.trim(),
      description: description.trim() || 'Événement officiel sur Ticket Pro CI.',
      date,
      time,
      location: location.trim(),
      city: city.trim(),
      imageUrl: finalImageUrl,
      galleryImages: finalGallery,
      status: 'active',
      createdAt: new Date().toISOString(),
      categories: categories.map((c) => ({
        ...c,
        name: c.name.trim(),
        priceFCFA: Number(c.priceFCFA),
        totalQuantity: Number(c.totalQuantity),
        soldQuantity: 0,
      })),
    };

    setSuccessMsg('Événement et billetterie créés avec succès !');
    setTimeout(() => {
      onEventCreated(newEvent);
    }, 600);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Navigation Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour au tableau de bord</span>
        </button>
        <span className="text-xs text-orange-600 font-mono font-bold flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" /> Nouvelle Billetterie Soirée
        </span>
      </div>

      {/* Main Container */}
      <div className="p-5 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-xs relative">
        {/* Title Header */}
        <div className="flex items-start sm:items-center gap-3.5 mb-6 pb-5 border-b border-slate-100">
          <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center flex-shrink-0 border border-orange-200">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight font-heading">
              Créer une nouvelle soirée
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Création 100% gratuite (0 FCFA) • Commission unique de 6 % prélevée uniquement sur les ventes effectives 🇨🇮.
            </p>
          </div>
        </div>

        {/* Pricing Guarantee Banner */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-orange-600 text-white shadow-xs">
              <Percent className="w-4 h-4 stroke-[2.5]" />
            </span>
            <div>
              <span className="font-extrabold text-slate-900 block text-xs">
                Modèle Transparent : 0 FCFA de frais d'inscription ou d'abonnement
              </span>
              <span className="text-slate-600 text-[11px]">
                Vous ne payez rien pour créer ou publier votre soirée. Seule une commission de 6 % s'applique sur les billets vendus.
              </span>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-orange-600 text-white font-bold text-[10px] whitespace-nowrap">
            0 FCFA d'avance
          </span>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-semibold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs sm:text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SECTION 1: Informations Générales */}
          <div className="space-y-4">
            <h2 className="text-xs font-black text-orange-600 uppercase tracking-wider flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-700 text-[11px] font-bold flex items-center justify-center">1</span>
              Informations Générales Soirée
            </h2>

            {/* 1. Nom de l'événement */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                <span>1. Nom de la soirée / événement <span className="text-orange-600">*</span></span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Neon Night Party Abidjan 2026"
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all font-medium"
                required
              />
            </div>

            {/* 2 & 3. Date, Heure, Ville */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-orange-600" />
                  <span>2. Date <span className="text-orange-600">*</span></span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-orange-500 transition-all"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-orange-600" />
                  <span>3. Heure <span className="text-orange-600">*</span></span>
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-orange-500 transition-all"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Ville / Commune</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-orange-500 transition-all cursor-pointer"
                >
                  <option value="Abidjan">Abidjan</option>
                  <option value="Assinie">Assinie</option>
                  <option value="Grand-Bassam">Grand-Bassam</option>
                  <option value="Yamoussoukro">Yamoussoukro</option>
                  <option value="Bouaké">Bouaké</option>
                  <option value="San-Pédro">San-Pédro</option>
                  <option value="Korhogo">Korhogo</option>
                </select>
              </div>
            </div>

            {/* 4. Lieu */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-600" />
                <span>4. Lieu / Club <span className="text-orange-600">*</span></span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: Palais de la Culture, Salle Anoumabo (Treichville)"
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all font-medium"
                required
              />
            </div>

            {/* 5. Description (optionnel) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  <span>5. Description <span className="text-slate-400 font-normal">(optionnel)</span></span>
                </label>
                <span className="text-[11px] text-slate-500">DJs, artistes & ambiance</span>
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Précisez le line-up DJ, l'ambiance, les horaires d'ouverture des portes et le dress code..."
                className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all resize-y"
              />
            </div>

            {/* SECTION: Affiche & Galerie de photos */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-orange-600" />
                  <span>Images & Galerie de l'événement</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium">
                  {galleryImages.length} photo{galleryImages.length > 1 ? 's' : ''} ajoutée{galleryImages.length > 1 ? 's' : ''}
                </span>
              </div>

              {/* Main Poster URL */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600">
                  Image principale (Flyer / Affiche officielle)
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setImageUrl(val);
                    if (val && !galleryImages.includes(val)) {
                      setGalleryImages([val, ...galleryImages.filter((img) => img !== imageUrl)]);
                    }
                  }}
                  placeholder="https://images.unsplash.com/... (URL de l'image principale)"
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500 transition-all"
                />
              </div>

              {/* Quick Themes Preset Suggestions */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-slate-500 font-medium">Thèmes photos suggérés pour vos soirées :</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Festival Afrobeat', url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop&q=80' },
                    { label: 'Gala Prestige', url: 'https://images.unsplash.com/photo-1511578314322-379afb476865?w=800&auto=format&fit=crop&q=80' },
                    { label: 'Plage & Beach Party', url: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800&auto=format&fit=crop&q=80' },
                    { label: 'Spectacle & Humour', url: 'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?w=800&auto=format&fit=crop&q=80' },
                    { label: 'Night Clubbing', url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop&q=80' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setImageUrl(preset.url);
                        if (!galleryImages.includes(preset.url)) {
                          setGalleryImages([...galleryImages, preset.url]);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 border border-slate-200 text-[11px] text-slate-700 transition-all cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3 text-orange-600" />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Add Custom Gallery Photo Input */}
              <div className="space-y-1.5 pt-2">
                <label className="text-[11px] font-semibold text-slate-600">
                  Ajouter d'autres photos pour enrichir la galerie de l'événement
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customPhotoInput}
                    onChange={(e) => setCustomPhotoInput(e.target.value)}
                    placeholder="Coller l'URL d'une photo supplémentaire..."
                    className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customPhotoInput.trim() && !galleryImages.includes(customPhotoInput.trim())) {
                        setGalleryImages([...galleryImages, customPhotoInput.trim()]);
                        setCustomPhotoInput('');
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    Ajouter
                  </button>
                </div>
              </div>

              {/* Live Thumbnails Preview Grid */}
              {galleryImages.length > 0 && (
                <div className="pt-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {galleryImages.map((img, idx) => (
                      <div
                        key={idx}
                        className="relative group rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100 shadow-xs"
                      >
                        <img
                          src={img}
                          alt={`Photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-orange-600/90 text-white text-[9px] font-black uppercase tracking-wider backdrop-blur-xs">
                            Affiche
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const newGallery = galleryImages.filter((_, i) => i !== idx);
                            setGalleryImages(newGallery);
                            if (idx === 0 && newGallery.length > 0) {
                              setImageUrl(newGallery[0]);
                            }
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/60 hover:bg-rose-600 text-white transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                          title="Supprimer cette photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: Catégories de Billets Dynamiques */}
          <div className="space-y-4 pt-5 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-xs font-black text-orange-600 uppercase tracking-wider flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-700 text-[11px] font-bold flex items-center justify-center">2</span>
                  6. Pass & Tarifs Soirée en FCFA
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Définissez les types de pass VIP, tarifs et quotas disponibles.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleAddCategory()}
                className="px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shadow-xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5] text-orange-600" />
                Ajouter un pass
              </button>
            </div>

            {/* Quick Preset Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-500 mr-1">Suggestions rapides :</span>
              {CATEGORY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleAddCategory(preset)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 hover:border-orange-300 text-[11px] text-slate-700 hover:text-orange-600 transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-orange-600" />
                  {preset}
                </button>
              ))}
            </div>

            {/* List of Dynamic Categories */}
            <div className="space-y-3 pt-1">
              {categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5 relative hover:border-slate-300 transition-all shadow-xs"
                >
                  {/* Category Card Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-600" />
                      <span className="text-xs font-bold text-slate-900 font-mono">
                        Pass #{idx + 1}
                      </span>
                      <span className="text-[11px] font-black text-orange-700 bg-orange-100 px-2.5 py-0.5 rounded-full border border-orange-200">
                        {formatFCFA(cat.priceFCFA || 0)}
                      </span>
                    </div>

                    {categories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(cat.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer flex items-center gap-1 text-[11px]"
                        title="Supprimer cette catégorie"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Supprimer</span>
                      </button>
                    )}
                  </div>

                  {/* Category Inputs Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Nom de la catégorie */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Nom du pass <span className="text-orange-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) => handleCategoryChange(cat.id, 'name', e.target.value)}
                        placeholder="Ex: Standard, VIP, Table..."
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-orange-500 font-medium"
                        required
                      />
                    </div>

                    {/* Prix en FCFA */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Prix (en FCFA) <span className="text-orange-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="500"
                          min="0"
                          value={cat.priceFCFA === 0 ? 0 : cat.priceFCFA || ''}
                          onChange={(e) =>
                            handleCategoryChange(cat.id, 'priceFCFA', Math.max(0, Number(e.target.value)))
                          }
                          placeholder="5000"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-orange-600 font-black focus:outline-none focus:border-orange-500"
                          required
                        />
                      </div>
                    </div>

                    {/* Quantité disponible */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Quota de places <span className="text-orange-600">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={cat.totalQuantity || ''}
                        onChange={(e) =>
                          handleCategoryChange(cat.id, 'totalQuantity', Math.max(1, Number(e.target.value)))
                        }
                        placeholder="200"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                        required
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Dynamic Live Capacity & 6% Commission Financial Simulator */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-1 rounded-lg bg-orange-100 text-orange-700">
                    <Percent className="w-4 h-4" />
                  </span>
                  <strong className="text-slate-900 text-sm font-bold font-heading">
                    Simulateur Financier (Modèle 6 %)
                  </strong>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                  Capacité : <strong className="text-slate-900">{totalCapacity} pass</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-semibold uppercase block">
                    1. Recette Brute Estimée (100%)
                  </span>
                  <span className="text-base font-black text-slate-900 font-heading">
                    {formatFCFA(potentialRevenue)}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">Si 100% des pass sont vendus</span>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200">
                  <span className="text-[10px] text-amber-700 font-semibold uppercase block">
                    2. Commission TICKET PRO (6 %)
                  </span>
                  <span className="text-base font-black text-amber-700 font-heading">
                    {formatFCFA(Math.round(potentialRevenue * 0.06))}
                  </span>
                  <span className="text-[10px] text-amber-600 block mt-0.5">Prélevée uniquement si vendu</span>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] text-emerald-800 font-semibold uppercase block">
                    3. Net Organisateur Estimé (94 %)
                  </span>
                  <span className="text-base font-black text-emerald-700 font-heading">
                    {formatFCFA(potentialRevenue - Math.round(potentialRevenue * 0.06))}
                  </span>
                  <span className="text-[10px] text-emerald-600 block mt-0.5">Reversé directement sur votre compte</span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3: 7. Boutons Enregistrer / Annuler */}
          <div className="pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm transition-all cursor-pointer text-center"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-7 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4 stroke-[2.5]" />
              {isSubmitting ? 'Enregistrement en cours...' : "Enregistrer la soirée"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

