(() => {
  "use strict";
  const now = new Date();
  const datetime = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()} ${now.getHours()}:${now.getMinutes()}:${now.getSeconds()}`;
  document.getElementById("parentkey").value = btoa(`contineo:${datetime}`);
  document.getElementById("portalForm").submit();
})();
