(function () {
    "use strict";

    function pad(n) {
        return String(n).padStart(2, "0");
    }

    function getNextDrop() {
        var agora = new Date();
        var alvo = new Date(agora);

        alvo.setHours(20, 0, 0, 0);

        if (agora >= alvo) {
            alvo.setDate(alvo.getDate() + 1);
        }

        return alvo;
    }

    function atualizarRelogio() {
        var agora = new Date();
        var alvo = getNextDrop();
        var diff = alvo - agora;

        if (diff <= 0) {
            diff = 0;
        }

        var totalSegundos = Math.floor(diff / 1000);
        var horas = Math.floor(totalSegundos / 3600);
        var minutos = Math.floor((totalSegundos % 3600) / 60);
        var segundos = totalSegundos % 60;

        var tempos = document.querySelectorAll("#tempo");
        tempos.forEach(function (tempo) {
            var spans = tempo.querySelectorAll("span");
            if (spans.length >= 5) {
                spans[0].textContent = pad(horas);
                spans[2].textContent = pad(minutos);
                spans[4].textContent = pad(segundos);
            }
        });

        var legendas = document.querySelectorAll("#legendas");
        legendas.forEach(function (legenda) {
            var spans = legenda.querySelectorAll("span");
            if (spans.length >= 3) {
                spans[0].textContent = "HORAS";
                spans[1].textContent = "MIN";
                spans[2].textContent = "SEG";
            }
        });
    }

    function iniciar() {
        atualizarRelogio();
        setInterval(atualizarRelogio, 1000);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar);
    } else {
        iniciar();
    }
})();