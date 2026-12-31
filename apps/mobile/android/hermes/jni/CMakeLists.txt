# OPEN-VERSE Mobile llama.cpp CMake build
# Downloads llama.cpp from GitHub at build time and compiles libllama-mobile.so
# for Android ARM64. Packaged into src/main/jniLibs/arm64-v8a/.

cmake_minimum_required(VERSION 3.22.1)
project("openverse-llama-mobile" LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
# Link llama/ggml statically into libllama-mobile.so, so their objects must be PIC.
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)

# llama.cpp version (pinned for reproducibility)
set(LLAMA_COMMIT "2342220a621866a309498e003a894d5083ec8909" CACHE STRING "llama.cpp commit")
set(LLAMA_ARCHIVE_URL "https://github.com/ggml-org/llama.cpp/archive/${LLAMA_COMMIT}.tar.gz" CACHE STRING "llama.cpp source archive")

# Only the core libraries are needed in the Android app.
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_CURL OFF CACHE BOOL "" FORCE)

# Download and build llama.cpp as part of this project. The tarball avoids a
# full git history clone and works with a pinned commit hash.
include(FetchContent)
FetchContent_Declare(
    llama_cpp
    URL "${LLAMA_ARCHIVE_URL}"
)
FetchContent_MakeAvailable(llama_cpp)

# Our thin mobile wrapper
include_directories(${llama_cpp_SOURCE_DIR})

add_library(llama-mobile SHARED
    llama-mobile.cpp
)

target_link_libraries(llama-mobile PRIVATE llama android log)

# Output directly into the app's jniLibs so it's packaged in the APK
set_target_properties(llama-mobile PROPERTIES
    LIBRARY_OUTPUT_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/../../../app/src/main/jniLibs/arm64-v8a"
    LIBRARY_OUTPUT_NAME "llama-mobile"
)

message(STATUS "[openverse-llama-mobile] Building libllama-mobile.so for ${ANDROID_ABI}")
message(STATUS "[openverse-llama-mobile] Output: $<TARGET_FILE:llama-mobile>")
