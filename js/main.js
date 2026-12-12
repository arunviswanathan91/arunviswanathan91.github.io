(function () {
  "use strict";

  /* If profile.jpg (or the photo published from the dashboard) fails to load,
     show the initials instead of a broken image. */
  var photo = document.getElementById("profile-photo");
  if (!photo) return;

  function initialsAvatarDataUri(initials) {
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 160'>" +
      "<rect width='160' height='160' fill='#1b1b1b'/>" +
      "<text x='80' y='100' font-size='58' font-family='Georgia,serif' fill='#ffffff' text-anchor='middle'>" + initials + "</text>" +
      "</svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  photo.addEventListener("error", function onErr() {
    photo.removeEventListener("error", onErr);
    photo.src = initialsAvatarDataUri("AV");
  });
})();
