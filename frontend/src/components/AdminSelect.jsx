import React, { Children, createContext, isValidElement, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

const AdminModuleContext = createContext(false);

export const AdminModuleScope = ({ children }) => (
  <AdminModuleContext.Provider value>
    <div className="admin-module-surface">{children}</div>
  </AdminModuleContext.Provider>
);

const getOptionItems = (children) =>
  Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === "optgroup") return Children.toArray(child.props.children);
    return child.type === "option" ? [child] : [];
  });

const getOptionValue = (option) =>
  option.props.value === undefined ? String(option.props.children ?? "") : String(option.props.value);

const getOptionLabel = (option) => option.props.children;

const AdminSelect = (props) => {
  const isAdminModule = useContext(AdminModuleContext);
  const {
    children,
    value,
    defaultValue,
    onChange,
    onKeyDown,
    onBlur,
    className = "",
    name,
    id,
    required,
    disabled,
    multiple,
    autoFocus,
    placement = "auto",
    ...buttonProps
  } = props;

  const options = getOptionItems(children);
  const optionValues = options.map(getOptionValue);
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(() =>
    defaultValue === undefined ? optionValues[0] ?? "" : String(defaultValue)
  );
  const selectedValue = String(isControlled ? value ?? "" : internalValue);
  const selectedIndex = Math.max(0, optionValues.indexOf(selectedValue));
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [menuPosition, setMenuPosition] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();
  const selectedOption = options[selectedIndex];
  const layoutClassName = className
    .split(/\s+/)
    .filter((token) => /^(?:[a-z0-9]+:)*(?:w-|min-w-|max-w-|flex-1$|flex-auto$|flex-initial$|grow$|shrink-0$|basis-|self-|col-span-|order-)/.test(token))
    .join(" ");

  useEffect(() => {
    if (!isAdminModule || multiple || !open) return undefined;
    const closeOnOutsidePointer = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [isAdminModule, multiple, open]);

  useLayoutEffect(() => {
    if (!isAdminModule || multiple || !open) return undefined;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const estimatedMenuHeight = options.length * 36 + 14;
      const menuHeight = Math.min(menuRef.current?.scrollHeight || estimatedMenuHeight, 256);
      const roomBelow = window.innerHeight - rect.bottom - 8;
      const roomAbove = rect.top - 8;
      const opensUp = placement !== "bottom"
        && roomBelow < Math.min(menuHeight, 180)
        && roomAbove > roomBelow;
      const availableHeight = Math.max(96, Math.min(menuHeight, opensUp ? roomAbove : roomBelow));
      setMenuPosition({
        position: "fixed",
        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
        width: rect.width,
        maxHeight: availableHeight,
        top: opensUp ? Math.max(8, rect.top - availableHeight - 6) : rect.bottom + 6,
        zIndex: 1000,
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isAdminModule, multiple, open, options.length, placement]);

  useEffect(() => {
    if (!isAdminModule || multiple || !open) return;
    document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isAdminModule, listId, multiple, open]);

  const moveActive = (start, direction) => {
    if (!options.length) return start;
    for (let step = 1; step <= options.length; step += 1) {
      const next = (start + direction * step + options.length * 2) % options.length;
      if (!options[next]?.props.disabled) return next;
    }
    return start;
  };

  const selectOption = (option, index) => {
    const nextValue = optionValues[index];
    if (!isControlled) setInternalValue(nextValue);
    onChange?.({
      target: { name, value: nextValue, selectedOptions: [{ value: nextValue, textContent: String(getOptionLabel(option) ?? "") }] },
      currentTarget: { name, value: nextValue },
    });
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const start = open ? activeIndex : selectedIndex;
      setActiveIndex(moveActive(start, event.key === "ArrowDown" ? 1 : -1));
      setOpen(true);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const edge = event.key === "Home" ? 1 : -1;
      setActiveIndex(edge === 1 ? moveActive(-1, 1) : moveActive(0, -1));
      setOpen(true);
      return;
    }
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else if (options[activeIndex] && !options[activeIndex].props.disabled) {
        selectOption(options[activeIndex], activeIndex);
      }
    }
  };

  const handleBlur = (event) => {
    if (menuRef.current?.contains(event.relatedTarget)) return;
    onBlur?.(event);
  };

  if (!isAdminModule || multiple) {
    return <select {...props}>{children}</select>;
  }

  return (
    <div ref={rootRef} className={`admin-custom-select ${layoutClassName}`} style={{ width: layoutClassName.includes("w-28") ? "7rem" : layoutClassName.includes("w-32") ? "8rem" : undefined }}>
      <select
        className="admin-custom-select-native"
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        value={selectedValue}
        required={required}
        disabled={disabled}
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        {children}
      </select>
      <button
        {...buttonProps}
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        aria-disabled={disabled || undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (!open) setActiveIndex(selectedIndex);
          setOpen((current) => !current);
        }}
        className="admin-custom-select-trigger"
      >
        <span className="admin-custom-select-value">{selectedOption ? getOptionLabel(selectedOption) : "Select an option"}</span>
        <ChevronDown size={16} aria-hidden="true" className={`admin-custom-select-chevron ${open ? "is-open" : ""}`} />
      </button>
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          id={listId}
          role="listbox"
          aria-label={buttonProps["aria-label"] || undefined}
          aria-labelledby={buttonProps["aria-labelledby"] || undefined}
          style={menuPosition}
          className="admin-custom-select-menu"
        >
          {options.map((option, index) => {
            const optionValue = optionValues[index];
            const selected = optionValue === selectedValue;
            const active = index === activeIndex;
            return (
              <button
                key={`${optionValue}-${index}`}
                id={`${listId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={option.props.disabled}
                tabIndex={-1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option, index)}
                className={`admin-custom-select-option ${selected ? "is-selected" : ""} ${active ? "is-active" : ""}`}
              >
                {getOptionLabel(option)}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminSelect;
