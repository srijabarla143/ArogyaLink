import React, { useEffect, useRef, useState } from 'react';
import { 
  MapPin, 
  Phone, 
  Navigation, 
  Clock, 
  Building2, 
  Cross, 
  ShieldCheck, 
  Star,
  ExternalLink
} from 'lucide-react';
import { MedicalFacility, SeniorProfile } from '../types';

declare const L: any;

interface NearbyHospitalsMapProps {
  facilities: MedicalFacility[];
  profile: SeniorProfile;
  highContrast: boolean;
}

export const NearbyHospitalsMap: React.FC<NearbyHospitalsMapProps> = ({
  facilities,
  profile,
  highContrast,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedFacility, setSelectedFacility] = useState<MedicalFacility | null>(facilities[0] || null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>({
    lat: 28.6139,
    lng: 77.2090,
  });

  // Fetch real browser geolocation if accessible
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => {
          // keep default
        }
      );
    }
  }, []);

  // Initialize and update Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || typeof L === 'undefined') return;

    // Destroy existing map if any
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    try {
      const map = L.map(mapContainerRef.current).setView([userLocation.lat, userLocation.lng], 14);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      // 1. Elder Home / Current Location Marker
      const homeIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: `<div style="background-color: #0d9488; width: 36px; height: 36px; border-radius: 50%; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.3); color: white; font-weight: bold; font-size: 18px;">🏠</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      L.marker([userLocation.lat, userLocation.lng], { icon: homeIcon })
        .addTo(map)
        .bindPopup(`<b>${profile.name}'s Location</b><br/>${profile.homeAddress}`);

      // 2. Add facilities markers
      const displayed = filterType === 'all' 
        ? facilities 
        : facilities.filter(f => f.type.toLowerCase().includes(filterType.toLowerCase()));

      displayed.forEach((fac) => {
        const isHospital = fac.type === 'Hospital' || fac.type === 'Emergency Clinic';
        const markerColor = isHospital ? '#dc2626' : '#16a34a';
        const markerEmoji = isHospital ? '🏥' : '💊';

        const facIcon = L.divIcon({
          className: 'custom-fac-marker',
          html: `<div style="background-color: ${markerColor}; width: 34px; height: 34px; border-radius: 50%; border: 2px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.25); color: white; font-size: 16px; cursor: pointer;">${markerEmoji}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

        const marker = L.marker([fac.lat, fac.lng], { icon: facIcon }).addTo(map);
        marker.bindPopup(`<b>${fac.name}</b><br/>${fac.type} • ${fac.distanceKm} km<br/>Phone: ${fac.phone}`);
        marker.on('click', () => {
          setSelectedFacility(fac);
        });
      });

      mapInstanceRef.current = map;
    } catch (e) {
      console.warn('Leaflet map initialization notice:', e);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [facilities, filterType, userLocation, profile]);

  const displayedFacilities = filterType === 'all'
    ? facilities
    : facilities.filter(f => f.type.toLowerCase().includes(filterType.toLowerCase()));

  return (
    <div className="space-y-5">
      {/* Top Banner & Filters */}
      <div className={`p-6 rounded-3xl border transition ${
        highContrast 
          ? 'bg-black text-yellow-300 border-yellow-400' 
          : 'bg-white text-slate-800 border-slate-200 shadow-sm'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-100 text-teal-800 text-xs font-bold uppercase tracking-wider mb-2">
              <MapPin className="w-3.5 h-3.5" />
              <span>Live Emergency GIS Radius</span>
            </div>
            <h2 className="text-2xl font-black font-['Outfit'] tracking-tight text-slate-900">
              Nearby Hospitals &amp; 24/7 Medical Care
            </h2>
            <p className="text-slate-600 text-sm mt-1">
              Interactive map of emergency centers, trauma care, and 24/7 pharmacies within 5 km of senior residence.
            </p>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl shrink-0">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterType === 'all' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({facilities.length})
            </button>
            <button
              onClick={() => setFilterType('hospital')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterType === 'hospital' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hospitals
            </button>
            <button
              onClick={() => setFilterType('pharmacy')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterType === 'pharmacy' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              24/7 Pharmacies
            </button>
          </div>
        </div>
      </div>

      {/* Map & Facility List Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Leaflet Map Canvas */}
        <div className="lg:col-span-2 rounded-3xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100 min-h-[380px] sm:min-h-[440px] relative">
          <div ref={mapContainerRef} className="w-full h-full min-h-[380px] sm:min-h-[440px] z-10" />

          {/* Map floating quick badge */}
          <div className="absolute top-3 left-3 z-20 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-md border border-slate-200 text-xs font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-ping" />
            <span>Senior Home: {profile.name}</span>
          </div>
        </div>

        {/* Facility Cards List */}
        <div className="space-y-3 lg:max-h-[440px] lg:overflow-y-auto pr-1">
          {displayedFacilities.map((fac) => {
            const isSelected = selectedFacility?.id === fac.id;
            const isHospital = fac.type.includes('Hospital') || fac.type.includes('Clinic');

            return (
              <div
                key={fac.id}
                onClick={() => setSelectedFacility(fac)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-teal-500 bg-teal-50/70 shadow-sm ring-2 ring-teal-200'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white ${
                      isHospital ? 'bg-red-600' : 'bg-emerald-600'
                    }`}>
                      {isHospital ? <Building2 className="w-5 h-5" /> : <Cross className="w-5 h-5" />}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm font-['Outfit']">
                        {fac.name}
                      </h4>
                      <span className="text-xs text-slate-500 font-medium">
                        {fac.type} • {fac.distanceKm} km away
                      </span>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    {fac.rating}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-2 line-clamp-1">
                  {fac.address}
                </p>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{fac.isOpen24Hours ? 'Open 24 Hours' : 'Open Today'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`https://maps.google.com/?q=${fac.lat},${fac.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                      title="Directions"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={`tel:${fac.phone.split('/')[0].trim()}`}
                      onClick={(e) => e.stopPropagation()}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1 shadow-2xs"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
