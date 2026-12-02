# IddSample: проверка сборки без установки

Исходник: [Microsoft Windows-driver-samples, `video/IndirectDisplay`](https://github.com/microsoft/Windows-driver-samples/tree/d49bb7d72f3651952b2b6e4ad28d14fe2247eb69/video/IndirectDisplay), commit `d49bb7d72f3651952b2b6e4ad28d14fe2247eb69`. Проверено на Windows 10 22H2, Visual Studio 2022 17.14.37906.3, SDK 10.1.26100.6901 и WDK 10.1.26100.6584.

Оригинал останавливается на предупреждении статического анализа C28183, которое проект считает ошибкой: результат `AvSetMmThreadCharacteristicsW()` может быть `NULL`, но передаётся в `AvRevertMmThreadCharacteristics()`. Патч [0001-check-avtask.patch](0001-check-avtask.patch) добавляет проверку перед вызовом. Исходники Microsoft вне этой строки не менялись.

```powershell
git clone https://github.com/microsoft/Windows-driver-samples.git
cd Windows-driver-samples
git checkout d49bb7d72f3651952b2b6e4ad28d14fe2247eb69
git apply ..\extendly\experiments\iddsample\0001-check-avtask.patch
& 'D:\DevTools\VisualStudio2022\MSBuild\Current\Bin\amd64\MSBuild.exe' 'video\IndirectDisplay\IddSampleDriver.sln' /m:1 /nr:false /t:Build /p:Configuration=Debug /p:Platform=x64 /p:WindowsTargetPlatformVersion=10.0.26100.0 /p:SignMode=Off /p:Inf2CatUseLocalTime=true /v:minimal
```

Пути в команде соответствуют проверенной машине; на другой машине укажите расположение своего 64-битного MSBuild. `/p:SignMode=Off` предотвращает создание/импорт тестового сертификата, поэтому результат **не пригоден для установки**. `/p:Inf2CatUseLocalTime=true` согласует проверку даты INF с локальной датой, которую пишет StampInf в часовом поясе UTC+3. Обычный 32-битный MSBuild здесь не загрузил `x86\InfVerif.dll`; 64-битный MSBuild прошёл эту проверку.

Результат после патча: exit code 0, INF signability test без ошибок и предупреждений, созданы `IddSampleDriver.dll`, `IddSampleDriver.inf`, `iddsampledriver.cat`, `IddSampleApp.exe`. Драйвер не устанавливался, монитор не появлялся. Сборка проверяет доступность toolchain и исходника, но не путь кадров IddCx, Windows 11 и работу реального дисплея.
