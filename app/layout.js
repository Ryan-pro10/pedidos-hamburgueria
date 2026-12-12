import "./globals.css";

export const metadata = {
  title: "Pedidos Hamburgueria",
  description: "Cardápio, cozinha, balcão e painel do dono sincronizados pelo Supabase",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
