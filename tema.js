/* Aplica el modo día / noche guardado antes de pintar la página (evita el parpadeo).
   Si nunca se eligió, el tablero sigue el tema del sistema. */
(function(){
  try{
    var t = localStorage.getItem('tablero-tema');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  }catch(e){}
})();
