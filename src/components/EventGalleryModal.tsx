import React, { useState } from 'react';
import { Event } from '../types';
import { X, ChevronLeft, ChevronRight, Image as ImageIcon, MapPin, Calendar } from 'lucide-react';
import { formatFrenchDate } from '../utils/formatters';

interface EventGalleryModalProps {
  event: Event;
  onClose: () => void;
  initialIndex?: number;
}

export const EventGalleryModal: React.FC<EventGalleryModalProps> = ({
  event,
  onClose,
  initialIndex = 0,
}) => {
  const images =
    event.galleryImages && event.galleryImages.length > 0
      ? event.galleryImages
      : event.imageUrl
      ? [event.imageUrl]
      : [];

  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  const prevImage = () => {
    setCurrentIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const nextImage = () => {
    setCurrentIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  if (images.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-white z-10">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-orange-50 text-orange-700 text-[11px] font-bold border border-orange-200">
                {event.city}
              </span>
              <h3 className="font-heading font-extrabold text-slate-900 text-base sm:text-lg truncate max-w-md">
                {event.title}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
              <span>📅 {formatFrenchDate(event.date)}</span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3 text-orange-600" /> {event.location}
              </span>
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Stage Image with Prev / Next Navigation */}
        <div className="relative flex-1 bg-slate-950 flex items-center justify-center min-h-[300px] sm:min-h-[420px] overflow-hidden group">
          <img
            src={images[currentIndex]}
            alt={`${event.title} - Photo ${currentIndex + 1}`}
            className="max-h-[60vh] w-auto max-w-full object-contain select-none transition-all duration-300"
          />

          {images.length > 1 && (
            <>
              {/* Left Arrow */}
              <button
                onClick={prevImage}
                className="absolute left-4 p-3 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-md transition-all cursor-pointer shadow-lg"
                title="Photo précédente"
              >
                <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
              </button>

              {/* Right Arrow */}
              <button
                onClick={nextImage}
                className="absolute right-4 p-3 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-md transition-all cursor-pointer shadow-lg"
                title="Photo suivante"
              >
                <ChevronRight className="w-6 h-6 stroke-[2.5]" />
              </button>

              {/* Counter Badge */}
              <div className="absolute bottom-4 right-4 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-mono font-bold backdrop-blur-md border border-white/20">
                {currentIndex + 1} / {images.length}
              </div>
            </>
          )}
        </div>

        {/* Thumbnail Strip Gallery below */}
        {images.length > 1 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 overflow-x-auto flex items-center gap-2.5">
            {images.map((img, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentIndex(idx)}
                className={`relative flex-shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                  currentIndex === idx
                    ? 'border-orange-600 ring-2 ring-orange-500/30 scale-105'
                    : 'border-slate-200 opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={img}
                  alt={`Vignette ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
