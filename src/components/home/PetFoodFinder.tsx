import { useMemo, useState } from 'react';
import { Check, PawPrint } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

type FinderPetType = 'dog' | 'cat' | 'small_pet' | 'bird' | 'fish';
type FinderAge = 'junior' | 'adult' | 'senior';

const BREEDS_BY_PET: Record<FinderPetType, string[]> = {
  dog: ['Golden Retriever', 'German Shepherd', 'French Bulldog', 'Labrador', 'Poodle / Toy Breed'],
  cat: ['British Shorthair', 'Arabian Mau', 'Persian', 'Scottish Fold', 'Ragdoll'],
  small_pet: ['Holland Lop Rabbit', 'Syrian Hamster', 'Guinea Pig'],
  bird: ['Budgerigar', 'Cockatiel', 'African Grey'],
  fish: ['Goldfish', 'Betta', 'Tropical Community'],
};

const WEIGHT_OPTIONS_BY_PET: Record<FinderPetType, { label: string; kg: number }[]> = {
  dog: [
    { label: '5 kg', kg: 5 },
    { label: '12 kg', kg: 12 },
    { label: '25 kg', kg: 25 },
    { label: '35+ kg', kg: 35 },
  ],
  cat: [
    { label: '2 kg', kg: 2 },
    { label: '4 kg', kg: 4 },
    { label: '6 kg', kg: 6 },
    { label: '8+ kg', kg: 8 },
  ],
  small_pet: [
    { label: '0.5 kg', kg: 0.5 },
    { label: '1.5 kg', kg: 1.5 },
    { label: '3 kg', kg: 3 },
  ],
  bird: [
    { label: 'Under 100 g', kg: 0.1 },
    { label: '100–400 g', kg: 0.3 },
    { label: '400+ g', kg: 0.6 },
  ],
  fish: [
    { label: 'Nano Tank (<30 L)', kg: 1 },
    { label: 'Medium Tank (60 L)', kg: 2 },
    { label: 'Large Aquarium (120+ L)', kg: 4 },
  ],
};

function computeFeedingEstimate(petType: FinderPetType, age: FinderAge, weightKg: number): string {
  if (petType === 'dog') {
    const bagKg = weightKg >= 20 ? 6 : 4;
    const dailyGrams = Math.round(
      (weightKg <= 10 ? 115 : weightKg <= 18 ? 165 : weightKg <= 28 ? 275 : 360) *
        (age === 'junior' ? 1.15 : age === 'senior' ? 0.9 : 1),
    );
    const days = Math.max(12, Math.round((bagKg * 1000) / dailyGrams));
    const ageLabel = age === 'junior' ? 'puppy' : age;
    return `${weightKg} kg ${ageLabel} dog: ${bagKg} kg bag lasts about ${days} days`;
  }
  if (petType === 'cat') {
    const bagKg = weightKg >= 6 ? 4 : 2;
    const dailyGrams = Math.round(
      (weightKg <= 3 ? 48 : weightKg <= 5 ? 65 : 85) *
        (age === 'junior' ? 1.15 : age === 'senior' ? 0.92 : 1),
    );
    const days = Math.max(18, Math.round((bagKg * 1000) / dailyGrams));
    const ageLabel = age === 'junior' ? 'kitten' : age;
    return `${weightKg} kg ${ageLabel} cat: ${bagKg} kg bag lasts about ${days} days`;
  }
  if (petType === 'small_pet') {
    const days = Math.max(20, Math.round(1500 / Math.max(25, weightKg * 28)));
    return `${weightKg} kg small pet: 1.5 kg hay & pellet pack lasts about ${days} days`;
  }
  if (petType === 'bird') {
    return 'Daily balanced seed & pellet blend: 1 kg pack lasts about 30 days';
  }
  return 'Slow-sinking staple flakes & pellets: 250 g tub lasts about 45 days';
}

export function PetFoodFinder() {
  const navigate = useNavigate();
  const [petType, setPetType] = useState<FinderPetType>('dog');
  const [breed, setBreed] = useState<string>(BREEDS_BY_PET.dog[0]);
  const [age, setAge] = useState<FinderAge>('adult');
  const [weightKg, setWeightKg] = useState<number>(12);

  const breeds = BREEDS_BY_PET[petType];
  const weights = WEIGHT_OPTIONS_BY_PET[petType];

  const handlePetTypeChange = (nextPet: FinderPetType) => {
    setPetType(nextPet);
    setBreed(BREEDS_BY_PET[nextPet][0]);
    const nextWeights = WEIGHT_OPTIONS_BY_PET[nextPet];
    setWeightKg(nextWeights[Math.min(1, nextWeights.length - 1)].kg);
  };

  const feedingSummary = useMemo(
    () => computeFeedingEstimate(petType, age, weightKg),
    [petType, age, weightKg],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (petType === 'dog' || petType === 'cat' || petType === 'small_pet') {
      params.set('pet', petType);
      params.set('type', 'food');
    } else {
      params.set('q', petType);
    }
    navigate(`/shop?${params.toString()}`);
  };

  return (
    <section
      aria-labelledby="pet-food-finder-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    >
      <div className="bg-[#EDF4EC] border border-[#DCE6DA] rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_8px_24px_-18px_rgba(40,89,67,0.3)]">
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 items-center gap-3"
        >
          <div className="lg:col-span-3 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#285943]/10 text-[#285943] flex items-center justify-center shrink-0">
              <PawPrint className="w-5 h-5" />
            </div>
            <h2
              id="pet-food-finder-heading"
              className="text-sm sm:text-base font-extrabold text-[#1F4A38] leading-snug"
            >
              Find the Right Food for Your Pet
            </h2>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="bg-white border border-[#DCE3DA] rounded-lg px-2.5 py-1.5 flex flex-col">
              <span className="text-[10px] font-semibold text-[#8A928C]">Pet Type</span>
              <select
                value={petType}
                onChange={(e) => handlePetTypeChange(e.target.value as FinderPetType)}
                aria-label="Pet Type"
                className="text-xs font-bold text-[#303A34] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="dog">Dog</option>
                <option value="cat">Cat</option>
                <option value="small_pet">Small Pet</option>
                <option value="bird">Bird</option>
                <option value="fish">Fish</option>
              </select>
            </label>

            <label className="bg-white border border-[#DCE3DA] rounded-lg px-2.5 py-1.5 flex flex-col">
              <span className="text-[10px] font-semibold text-[#8A928C]">Breed</span>
              <select
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                aria-label="Breed"
                className="text-xs font-bold text-[#303A34] bg-transparent focus:outline-none cursor-pointer"
              >
                {breeds.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="bg-white border border-[#DCE3DA] rounded-lg px-2.5 py-1.5 flex flex-col">
              <span className="text-[10px] font-semibold text-[#8A928C]">Age</span>
              <select
                value={age}
                onChange={(e) => setAge(e.target.value as FinderAge)}
                aria-label="Age"
                className="text-xs font-bold text-[#303A34] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="junior">{petType === 'cat' ? 'Kitten' : 'Puppy / Young'}</option>
                <option value="adult">Adult</option>
                <option value="senior">Senior</option>
              </select>
            </label>

            <label className="bg-white border border-[#DCE3DA] rounded-lg px-2.5 py-1.5 flex flex-col">
              <span className="text-[10px] font-semibold text-[#8A928C]">Weight</span>
              <select
                value={String(weightKg)}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                aria-label="Weight"
                className="text-xs font-bold text-[#303A34] bg-transparent focus:outline-none cursor-pointer tabular-nums"
              >
                {weights.map((w) => (
                  <option key={w.label} value={String(w.kg)}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#E87A24] hover:bg-[#d56c1b] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              Get My Recommendation
            </button>
          </div>
        </form>

        <div className="pt-2 border-t border-[#DCE6DA] flex items-center justify-center gap-2 text-xs font-semibold text-[#1F4A38]">
          <span className="w-4 h-4 rounded-full bg-[#285943] text-white inline-flex items-center justify-center shrink-0">
            <Check className="w-2.5 h-2.5" />
          </span>
          <span data-testid="feeding-estimate-text" className="tabular-nums">
            {feedingSummary}
          </span>
        </div>
      </div>
    </section>
  );
}
