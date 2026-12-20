cmake_minimum_required(VERSION 3.22.1)
project(coopbattle C)

add_library(coop SHARED
    jni_bridge.c
    config.c
    minjson.c
    auth.c)

find_library(log-lib log)
find_library(android-lib android)

target_include_directories(coop PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})

target_link_libraries(coop ${log-lib} ${android-lib})
