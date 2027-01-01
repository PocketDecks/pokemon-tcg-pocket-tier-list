import { createContext, useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { FREE_DECK_AMOUNT } from "../app/constants";
import { SortBy } from "../app/sort-by";
export { SortBy };

interface FilterContextType {
  energy: string | null;
  setEnergy: (energy: string | null) => void;
  pokemonType: string | null;
  setPokemonType: (type: string | null) => void;
  pokemonTypeMode: "include" | "exclude";
  setPokemonTypeMode: (mode: "include" | "exclude") => void;
  builtOnEnergy: string | null;
  setBuiltOnEnergy: (energy: string | null) => void;
  includeEx: boolean;
  setIncludeEx: (include: boolean) => void;
  deckAmount: number;
  setDeckAmount: (deckAmount: number) => void;
  sortBy: SortBy;
  setSortBy: (sortBy: SortBy) => void;
  expansion: string | null;
  setExpansion: (expansion: string | null) => void;
  latestExpansionCards: number | null;
  setLatestExpansionCards: (count: number | null) => void;
  /** Back to the defaults of the Supporter-only tier list filters. */
  resetTierListFilters: () => void;
}

export const FilterContext = createContext<FilterContextType>({
  energy: null,
  setEnergy: () => { },
  pokemonType: null,
  setPokemonType: () => { },
  pokemonTypeMode: "include",
  setPokemonTypeMode: () => { },
  builtOnEnergy: null,
  setBuiltOnEnergy: () => { },
  includeEx: true,
  setIncludeEx: () => { },
  deckAmount: FREE_DECK_AMOUNT,
  setDeckAmount: () => { },
  sortBy: SortBy.POWER,
  setSortBy: () => { },
  expansion: null,
  setExpansion: () => { },
  latestExpansionCards: null,
  setLatestExpansionCards: () => { },
  resetTierListFilters: () => { },
});

interface Props {
  children: ReactNode;
}

const FilterContextProvider = ({ children }: Props) => {
  const [energy, setEnergy] = useState<string | null>(null);
  const [pokemonType, setPokemonType] = useState<string | null>(null);
  const [pokemonTypeMode, setPokemonTypeMode] = useState<"include" | "exclude">("include");
  const [builtOnEnergy, setBuiltOnEnergy] = useState<string | null>(null);
  const [includeEx, setIncludeEx] = useState<boolean>(true);
  const [deckAmount, setDeckAmount] = useState<number>(FREE_DECK_AMOUNT);
  const [sortBy, setSortBy] = useState<SortBy>(SortBy.POWER);
  const [expansion, setExpansion] = useState<string | null>(null);
  const [latestExpansionCards, setLatestExpansionCards] = useState<number | null>(null);

  const resetTierListFilters = useCallback(() => {
    setEnergy(null);
    setPokemonType(null);
    setPokemonTypeMode("include");
    setBuiltOnEnergy(null);
    setIncludeEx(true);
    setDeckAmount(FREE_DECK_AMOUNT);
    setSortBy(SortBy.POWER);
    setLatestExpansionCards(null);
  }, []);

  const value = useMemo(
    () => ({
      energy,
      setEnergy,
      pokemonType,
      setPokemonType,
      pokemonTypeMode,
      setPokemonTypeMode,
      builtOnEnergy,
      setBuiltOnEnergy,
      includeEx,
      setIncludeEx,
      deckAmount,
      setDeckAmount,
      sortBy,
      setSortBy,
      expansion,
      setExpansion,
      latestExpansionCards,
      setLatestExpansionCards,
      resetTierListFilters,
    }),
    [
      energy,
      setEnergy,
      pokemonType,
      setPokemonType,
      pokemonTypeMode,
      setPokemonTypeMode,
      builtOnEnergy,
      setBuiltOnEnergy,
      includeEx,
      setIncludeEx,
      deckAmount,
      setDeckAmount,
      sortBy,
      setSortBy,
      expansion,
      setExpansion,
      latestExpansionCards,
      setLatestExpansionCards,
      resetTierListFilters,
    ]
  );

  return (
    <FilterContext.Provider value={value}>
      {children}
    </FilterContext.Provider>
  );
};

export default FilterContextProvider;
