"use client";

import { createContext, useContext, useState, useCallback } from "react";
import Toast from "./Toast";

interface ToastMessage {
  id: string;
  message: string;
  type: "success" | "error";
}

interface ToastContainerProps {
  children: React.ReactNode;
}

const ToastContext = createContext<(message: string, type: "success" | "error") => void>(() => {});

export function ToastProvider({ children }: ToastContainerProps) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (message: string, type: "success" | "error") => {
      const id = Math.random().toString(36).substr(2, 9);
      setToasts((prev) => [...prev, { id, message, type }]);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => removeToast(toast.id)}
        />
      ))}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return { showToast: useContext(ToastContext) };
}
