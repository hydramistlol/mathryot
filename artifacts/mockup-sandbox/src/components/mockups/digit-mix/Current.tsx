import { useRef, useState } from "react";
import { Check, ChevronUp, ChevronDown, X } from "lucide-react";
import "./_group.css";
import "./_preview.css";
export function Current() {
 const selectedTab: string = "addition";
 const [settings,setSettings] = useState({addition:{digitLengthMode:"different",digitLengths:[3,4]}});
 const [openRange,setOpenRange] = useState(false); const [currentRange,setCurrentRange] = useState("1-9");
 const rangeControlRef=useRef(null),rangeButtonRef=useRef(null),rangeMenuRef=useRef(null);
 const operationNames:Record<string,string>={addition:"Сложение"}; const multiplicationRangeHint=""; const currentRangeLabel=currentRange; const rangeMenuMaxHeight=260; const rangeMenuOptions=[{id:"1-9",label:"Однозначные числа",description:"От 1 до 9"},{id:"10-99",label:"Двузначные числа",description:"От 10 до 99"}]; const menuDirection="down";
 function updateAdditionSettings(value: Partial<typeof settings.addition>, _section:string) {setSettings({...settings,addition:{...settings.addition,...value}})}
 function toggleAdditionDigitLength(digits:number) {const selected=settings.addition.digitLengths.includes(digits); if(selected&&settings.addition.digitLengths.length<=2)return; updateAdditionSettings({digitLengths:selected?settings.addition.digitLengths.filter(d=>d!==digits):[...settings.addition.digitLengths,digits]},"numbers");}
 function openRangeMenu(){setOpenRange(!openRange)} function selectRange(value:string){setCurrentRange(value);setOpenRange(false)}
 return <main className="memory-page masikov-refined digit-preview"><section className="digit-preview-panel">          <div
            
            className={`section-caption number-range-caption ${false ? "is-highlighted" : ""}`}
          >
            <div className="section-caption-copy">
        <span className="number-range-title">Числа для примеров</span>
              <span className="section-caption-note">
                {selectedTab === "multiplication"
                  ? multiplicationRangeHint
            : "Выберите диапазон"}
              </span>
            </div>
            
          </div>
          {selectedTab === "addition" && (
            <div className="addition-digit-length-control">
              <span className="addition-control-label">Разрядность в примере</span>
              <div className="addition-control-options" role="group" aria-label="Разрядность в примере">
                <button
                  className="addition-option-button"
                  type="button"
                  aria-pressed={settings.addition.digitLengthMode === "same"}
                  onClick={() => {
                    setOpenRange(false);
                    updateAdditionSettings({ digitLengthMode: "same" }, "numbers");
                  }}
                  data-testid="addition-digit-length-same"
                >
                  Одинаковая
                </button>
                <button
                  className="addition-option-button"
                  type="button"
                  aria-pressed={settings.addition.digitLengthMode === "different"}
                  onClick={() => {
                    setOpenRange(false);
                    updateAdditionSettings({ digitLengthMode: "different" }, "numbers");
                  }}
                  data-testid="addition-digit-length-different"
                >
                  Разная
                </button>
              </div>
            </div>
          )}
          <div className={`setting-row ${selectedTab === "addition" && settings.addition.digitLengthMode === "different" ? "addition-mixed-digit-row" : ""}`}>
            <div className="range-setting-copy">
              <span>{operationNames[selectedTab]}</span>
              {selectedTab === "subtraction" && (
                <span className="range-setting-note">Из большего числа вычитается меньшее</span>
              )}
            </div>
            {selectedTab === "addition" && settings.addition.digitLengthMode === "different" ? (
              <div className="addition-control-options addition-digit-length-options" role="group" aria-label="Доступные разрядности">
                {[1, 2, 3, 4].map((digits) => {
                  const selected = settings.addition.digitLengths.includes(digits);
                  return (
                    <button
                      className="addition-option-button"
                      type="button"
                      key={digits}
                      aria-pressed={selected}
                      disabled={selected && settings.addition.digitLengths.length <= 2}
                      onClick={() => toggleAdditionDigitLength(digits)}
                      data-testid={`addition-digit-length-${digits}`}
                    >
                      {digits} {digits === 1 ? "разряд" : "разряда"}
                    </button>
                  );
                })}
              </div>
            ) : (
            <div className={`range-control ${openRange ? "menu-open" : ""}`} ref={rangeControlRef}>
              <button
                ref={rangeButtonRef}
                className={`select-trigger ${openRange ? `open ${menuDirection}` : ""}`}
                type="button"
                aria-label="Диапазон чисел"
                aria-expanded={openRange}
                aria-haspopup="listbox"
                onClick={openRangeMenu}
                data-testid="button-range-menu"
              >
                <span>{currentRangeLabel}</span>
                {openRange ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
              {openRange && (
                <div className={`select-menu ${menuDirection}`} data-testid="menu-ranges">
                  <div className="select-menu-header">
                    <span>Выберите диапазон чисел</span>
                    <button
                      className="select-menu-close"
                      type="button"
                      aria-label="Закрыть выбор диапазона"
                      onClick={() => setOpenRange(false)}
                      data-testid="button-close-range-menu"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div
                    ref={rangeMenuRef}
                    className="select-options-list"
                    style={{ maxHeight: rangeMenuMaxHeight }}
                    role="listbox"
                    aria-label="Диапазон чисел"
                    data-testid="list-ranges"
                  >
                    {rangeMenuOptions.map((option) => (
                      <button
                        className="select-option range-option"
                        key={option.id}
                        type="button"
                        role="option"
                        aria-selected={currentRange === option.id}
                        onClick={() => selectRange(option.id)}
                        data-testid={`option-range-${option.id}`}
                      >
                        <span className="range-option-copy">
                          <span className="range-option-title">{option.label}</span>
                          <span className="range-option-description">{option.description}</span>
                        </span>
                        {currentRange === option.id && <Check size={17} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
</section></main>
}