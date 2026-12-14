/*
 * Configuração pública do Firebase para o Agracta.
 *
 * Este arquivo será preenchido depois que o projeto Firebase for criado.
 * As regras do Firestore, e não esta configuração, protegem os dados.
 */
window.AGRACTA_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCW1NuYjQRiUE0LW8m8LVXH3Zq93t38eRc",
  authDomain: "agracta-vyktorbio.firebaseapp.com",
  projectId: "agracta-vyktorbio",
  storageBucket: "agracta-vyktorbio.firebasestorage.app",
  messagingSenderId: "233340638221",
  appId: "1:233340638221:web:ef470d53bb8fdf5fe87144"
};

/*
 * Fotos no Google Drive (473, opcional, vem desligado em cada aparelho).
 * "ID do cliente" OAuth do tipo Aplicativo da Web, do mesmo projeto, com a
 * origem https://agracta.com.br autorizada. É público (vai no navegador de
 * todo mundo), como a apiKey acima. Vazio = o Drive ainda não foi ligado e a
 * tela explica isso. Passo a passo: docs/VALIDACAO-SISTEMA.md, apêndice C.
 */
window.AGRACTA_GOOGLE_DRIVE_CLIENT_ID = "";
